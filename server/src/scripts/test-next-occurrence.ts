/**
 * Sanity check the date enrichment math.
 * Run: pnpm tsx server/src/scripts/test-next-occurrence.ts
 */
import AIService from '@/services/ai/ai.service';

const svc = new AIService();
const enrich = (svc as any).attachNextOccurrenceDates.bind(svc);

// Schedule mirrors what executor returns: day_of_week ints + times.
// User's actual schedule: classes on Friday(5), Monday(1), Tuesday(2), Wednesday(3) at 11:30-12:30.
const sample = {
    schedules: [
        { day_of_week: 5, start_time: "11:30", end_time: "12:30", batch_id: { title: "P101 Prenatal", course_id: { title: "Complete Care Prenatal Program" }, zoom_join_url: "https://zoom/x" } },
        { day_of_week: 1, start_time: "11:30", end_time: "12:30", batch_id: { title: "P101 Prenatal", course_id: { title: "Complete Care Prenatal Program" }, zoom_join_url: "https://zoom/x" } },
        { day_of_week: 2, start_time: "11:30", end_time: "12:30", batch_id: { title: "P101 Prenatal", course_id: { title: "Complete Care Prenatal Program" }, zoom_join_url: "https://zoom/x" } },
        { day_of_week: 3, start_time: "11:30", end_time: "12:30", batch_id: { title: "P101 Prenatal", course_id: { title: "Complete Care Prenatal Program" }, zoom_join_url: "https://zoom/x" } }
    ]
};

const out = enrich(sample) as any;
console.log("Enriched schedules:");
for (const s of out.schedules) {
    console.log(`  dow=${s.day_of_week}  next=${s.next_occurrence_date} (${s.next_occurrence_day_name})  days_until=${s.days_until}  ongoing=${s.is_ongoing}`);
}

const next = [...out.schedules].sort((a: any, b: any) => a.days_until - b.days_until)[0];
console.log(`\nPicked next class: ${next.next_occurrence_day_name} ${next.next_occurrence_date} at ${next.start_time}-${next.end_time}`);
