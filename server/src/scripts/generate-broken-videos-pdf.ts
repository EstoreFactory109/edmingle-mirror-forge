import 'dotenv/config';
import path from 'path';
import mongoose from 'mongoose';
import { chromium } from '@playwright/test';
import { env } from '@/config/configurations';
import CurriculumMaterial from '@/models/Curriculum/curriculum_materials.model';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import Curriculum from '@/models/Curriculum/curriculum.model';
import Course from '@/models/Courses/course.model';
import { auditVideoMaterials } from '@/utils/youtubeUtils';

const key = (v: unknown) => String(v ?? '');
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

interface Row {
  course: string; curriculum: string; section: string;
  material: string; url: string; reason: string; id: string;
}

(async () => {
  await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

  const materials = await CurriculumMaterial.find({ type: 'video' })
    .select('_id title type url section_id').lean();
  const dead = await auditVideoMaterials(materials as any);

  // Resolve Section -> Curriculum -> Course names for each broken material.
  const materialById = new Map(materials.map((m: any) => [key(m._id), m]));
  const sectionIds = [...new Set(dead.map((d) => key(materialById.get(d.id)?.section_id)).filter(Boolean))];
  const sections = await CurriculumSection.find({ _id: { $in: sectionIds } }).select('_id name curriculum_id').lean();
  const sectionById = new Map(sections.map((s: any) => [key(s._id), s]));
  const curriculumIds = [...new Set(sections.map((s: any) => key(s.curriculum_id)).filter(Boolean))];
  const curricula = await Curriculum.find({ _id: { $in: curriculumIds } }).select('_id name course_id').lean();
  const curriculumById = new Map(curricula.map((c: any) => [key(c._id), c]));
  const courseIds = [...new Set(curricula.map((c: any) => key(c.course_id)).filter(Boolean))];
  const courses = await Course.find({ _id: { $in: courseIds } }).select('_id title').lean();
  const courseById = new Map(courses.map((c: any) => [key(c._id), c]));

  const rows: Row[] = dead.map((d) => {
    const section = sectionById.get(key(materialById.get(d.id)?.section_id));
    const curriculum = section ? curriculumById.get(key(section.curriculum_id)) : undefined;
    const course = curriculum ? courseById.get(key(curriculum.course_id)) : undefined;
    return {
      course: course?.title ?? '(unknown course)',
      curriculum: curriculum?.name ?? '(unknown curriculum)',
      section: section?.name ?? '(unknown section)',
      material: d.title ?? '(untitled)',
      url: d.url || '(no URL set)',
      reason: d.reason === 'missing url' ? 'No URL set' : 'Video not found (404)',
      id: d.id,
    };
  });

  // Group by course for a readable layout.
  const byCourse = new Map<string, Row[]>();
  for (const r of rows) {
    if (!byCourse.has(r.course)) byCourse.set(r.course, []);
    byCourse.get(r.course)!.push(r);
  }

  const today = process.env.REPORT_DATE || ''; // optional; Date.now is avoided for determinism
  let body = '';
  let n = 0;
  for (const [course, list] of byCourse) {
    body += `<h2>${esc(course)} <span class="count">(${list.length})</span></h2>`;
    body += `<table>
      <thead><tr>
        <th class="no">#</th>
        <th class="loc">Curriculum / Section</th>
        <th class="mat">Video (material)</th>
        <th class="old">Current link (broken)</th>
        <th class="new">✍️ Correct new link</th>
        <th class="mid">Material ID</th>
      </tr></thead><tbody>`;
    for (const r of list) {
      n += 1;
      body += `<tr>
        <td class="no">${n}</td>
        <td class="loc"><div class="cur">${esc(r.curriculum)}</div><div class="sec">${esc(r.section)}</div></td>
        <td class="mat">${esc(r.material)}<div class="reason">${esc(r.reason)}</div></td>
        <td class="old">${esc(r.url)}</td>
        <td class="new"></td>
        <td class="mid">${esc(r.id)}</td>
      </tr>`;
    }
    body += `</tbody></table>`;
  }

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: A4 landscape; margin: 14mm 10mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, Arial, sans-serif; color: #1a1a1a; font-size: 10px; }
    h1 { font-size: 18px; margin: 0 0 2px; }
    .sub { color: #555; font-size: 11px; margin: 0 0 14px; }
    h2 { font-size: 12px; background: #f3e8ff; color: #5b21b6; padding: 6px 8px; border-radius: 4px; margin: 16px 0 6px; page-break-after: avoid; }
    h2 .count { color: #7c3aed; font-weight: normal; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td { border: 1px solid #d4d4d8; padding: 5px 6px; text-align: left; vertical-align: top; word-break: break-word; }
    th { background: #fafafa; font-size: 9px; text-transform: uppercase; letter-spacing: .3px; color: #444; }
    tr { page-break-inside: avoid; }
    .no { width: 3%; text-align: center; color: #888; }
    .loc { width: 22%; }
    .loc .cur { font-weight: 600; }
    .loc .sec { color: #666; }
    .mat { width: 19%; font-weight: 600; }
    .mat .reason { font-weight: normal; color: #b91c1c; font-size: 8.5px; margin-top: 2px; }
    .old { width: 18%; color: #b91c1c; font-family: ui-monospace, monospace; font-size: 8.5px; }
    .new { width: 24%; background: #fffbeb; }
    .mid { width: 14%; font-family: ui-monospace, monospace; font-size: 8px; color: #555; }
  </style></head><body>
    <h1>Broken Curriculum Videos — Replacement Worklist</h1>
    <p class="sub">${rows.length} video material(s) are not playable for students (all return HTTP 404 — the YouTube video was deleted or re-uploaded under a new ID; none are private). Fill the “Correct new link” column and send back.${today ? ` &nbsp;·&nbsp; Generated ${esc(today)}` : ''}</p>
    ${body}
  </body></html>`;

  const outPath = path.resolve(process.cwd(), 'broken-curriculum-videos.pdf');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({ path: outPath, printBackground: true, landscape: true, format: 'A4' });
  await browser.close();

  console.log(`Rows: ${rows.length}`);
  console.log(`PDF written to: ${outPath}`);

  await mongoose.disconnect();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
