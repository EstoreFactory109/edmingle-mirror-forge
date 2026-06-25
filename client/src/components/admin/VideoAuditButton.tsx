import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Video, Loader2 } from 'lucide-react';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';

interface AuditItem {
  materialId: string;
  title: string;
  course: string;
  curriculum: string;
  section: string;
  url: string | null;
  status: 'deleted_or_private' | 'missing_url' | 'malformed_url';
  detail: string;
}
interface AuditResult {
  totalVideos: number;
  okCount: number;
  brokenItems: AuditItem[];
  embeddingNote: string;
  finishedAtIso?: string;
}

// Plain-English "what to do" per problem type.
const FIX_HINT: Record<AuditItem['status'], string> = {
  deleted_or_private: 'Re-upload or relink the video on YouTube and set it to Public or Unlisted, then update this lesson\'s link.',
  missing_url: 'Add the correct YouTube link to this lesson.',
  malformed_url: 'Fix the link so it is a full YouTube URL (for example: https://youtu.be/XXXXXXXXXXX).',
};
const PROBLEM_LABEL: Record<AuditItem['status'], string> = {
  deleted_or_private: 'Video link not working (deleted / private / wrong link)',
  missing_url: 'No video link set',
  malformed_url: 'Invalid link',
};

const authHeaders = () => {
  const token = getAccessToken();
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

const VideoAuditButton = () => {
  const [running, setRunning] = useState(false);
  const [statusText, setStatusText] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const buildPdf = async (result: AuditResult) => {
    // Lazy-load jsPDF so its (heavy) code is a separate chunk, only fetched when
    // an admin actually generates a report — keeps it out of the main app bundle.
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 40;
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const maxW = pageW - margin * 2;
    let y = margin;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageH - margin) { doc.addPage(); y = margin; }
    };
    const line = (text: string, opts: { size?: number; bold?: boolean; color?: [number, number, number]; gap?: number } = {}) => {
      const { size = 11, bold = false, color = [20, 20, 20], gap = 4 } = opts;
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      doc.setTextColor(...color);
      const wrapped = doc.splitTextToSize(text, maxW) as string[];
      for (const w of wrapped) { ensureSpace(size + gap); doc.text(w, margin, y); y += size + gap; }
    };

    line('Course Video Health Report', { size: 20, bold: true, gap: 8 });
    const when = result.finishedAtIso ? new Date(result.finishedAtIso).toLocaleString('en-IN') : new Date().toLocaleString('en-IN');
    line(`Generated: ${when}`, { size: 10, color: [110, 110, 110], gap: 10 });

    // Summary
    line('Summary', { size: 14, bold: true, gap: 6 });
    line(`Total videos checked: ${result.totalVideos}`);
    line(`Working fine: ${result.okCount}`);
    line(`Problems found: ${result.brokenItems.length}`, { bold: result.brokenItems.length > 0, color: result.brokenItems.length > 0 ? [180, 30, 30] : [20, 120, 40] });
    if (result.embeddingNote) line(`Note: ${result.embeddingNote}`, { size: 9, color: [110, 110, 110], gap: 8 });
    y += 6;

    if (result.brokenItems.length === 0) {
      line('Great news — every course video is playable for students. No action needed.', { size: 12, bold: true, color: [20, 120, 40] });
    } else {
      line('Videos that need attention', { size: 14, bold: true, gap: 8 });
      // Group by course for readability.
      const byCourse = new Map<string, AuditItem[]>();
      for (const it of result.brokenItems) {
        if (!byCourse.has(it.course)) byCourse.set(it.course, []);
        byCourse.get(it.course)!.push(it);
      }
      let n = 0;
      for (const [course, items] of byCourse) {
        ensureSpace(40);
        y += 6;
        line(`${course}  (${items.length})`, { size: 12, bold: true, color: [60, 30, 120], gap: 6 });
        for (const it of items) {
          n += 1;
          ensureSpace(70);
          line(`${n}. ${it.title}`, { size: 11, bold: true });
          line(`Location: ${it.curriculum} → ${it.section}`, { size: 9, color: [110, 110, 110] });
          line(`Problem: ${PROBLEM_LABEL[it.status]}`, { size: 10, color: [180, 30, 30] });
          line(`Why: ${it.detail}`, { size: 10 });
          line(`What to do: ${FIX_HINT[it.status]}`, { size: 10, color: [20, 90, 160] });
          line(`Link: ${it.url || '(none)'}`, { size: 9, color: [110, 110, 110] });
          line(`Reference ID: ${it.materialId}`, { size: 8, color: [150, 150, 150], gap: 8 });
        }
      }
    }

    doc.save(`course-video-health-report-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const finish = (ok: boolean) => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    setRunning(false);
    setStatusText('');
    if (!ok) toast.error('Video check failed. Please try again.');
  };

  const poll = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.admin.videoAuditStatus}`, { headers: authHeaders(), credentials: 'include' });
      const data = await res.json();
      const s = data?.data;
      if (!s) return;
      if (s.status === 'running') {
        const p = s.progress || {};
        setStatusText(`Checking videos… ${p.checked || 0}/${p.total || '?'}`);
        return;
      }
      if (s.status === 'error') { finish(false); return; }
      if (s.status === 'done') {
        const r = await fetch(`${API_BASE_URL}${API_ENDPOINTS.admin.videoAuditResult}`, { headers: authHeaders(), credentials: 'include' });
        const rd = await r.json();
        if (!r.ok || !rd?.data) { finish(false); return; }
        const result: AuditResult = rd.data;
        await buildPdf(result);
        toast.success(`Done — ${result.brokenItems.length} problem(s) found in ${result.totalVideos} videos. Report downloaded.`);
        finish(true);
      }
    } catch {
      finish(false);
    }
  };

  const start = async () => {
    setRunning(true);
    setStatusText('Starting…');
    try {
      const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.admin.videoAuditRun}`, { method: 'POST', headers: authHeaders(), credentials: 'include' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d?.message || 'Could not start the video check');
        setRunning(false);
        setStatusText('');
        return;
      }
      toast.info('Checking all course videos… this can take a few minutes. The report will download automatically.');
      pollRef.current = setInterval(poll, 3000);
      poll();
    } catch {
      setRunning(false);
      setStatusText('');
      toast.error('Could not start the video check');
    }
  };

  return (
    <Button onClick={start} disabled={running} variant="outline" className="flex items-center gap-2" title="Check every course video and download a report">
      {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}
      {running ? (statusText || 'Checking…') : 'Check Videos'}
    </Button>
  );
};

export default VideoAuditButton;
