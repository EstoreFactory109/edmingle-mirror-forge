
export interface UserDisplayDate {
  user_id: string;
  display_date: string | Date;
}

export interface Material {
  id: string;
  title: string;
  description: string | null;
  type: string;
  url: string | null;
  content?: string | null;
  is_required: boolean;
  material_order: number;
  created_at: string;
  updated_at?: string;
  section_id: string;
  display: 'all' | 'trainer' | 'student' | 'none';
  automate: boolean;
  schedule_type?: 'date' | 'day'; // 'date' = fixed date (48h window), 'day' = recurring weekday(s)
  schedule_date?: string;
  schedule_days?: string[]; // IST weekdays for day-wise automation (e.g. ['monday', 'thursday'])
  schedule_week_interval?: number; // Day-wise only: show every Nth week (1 = every week)
  schedule_anchor_date?: string; // Day-wise only: a date in a week in which the material shows
  // webinar_schedules_for_students: sent over WhatsApp, never rendered to students
  webinar_link?: string;
  webinar_link_mode?: 'single' | 'multiple';
  webinar_schedule_type?: 'date' | 'day';
  webinar_schedule_date?: string;
  webinar_schedule_days?: string[];
  user_display_dates?: UserDisplayDate[];
  // Format for frontend usage
  order?: number;
  isRequired?: boolean;
}

export interface CurriculumSection {
  id: string;
  name: string;
  description: string | null;
  is_prerequisite: boolean | null;
  section_order: number;
  curriculum_id: string;
  display: 'all' | 'trainer' | 'student' | 'none';
  created_at: string;
  updated_at?: string;
}

// Section represents the formatted version of CurriculumSection for frontend use
export interface Section {
  id: string;
  name: string;
  description: string;
  order: number;
  isPrerequisite: boolean;
  materials: Material[];
  display: 'all' | 'trainer' | 'student' | 'none';
  // Add properties to maintain compatibility with CurriculumSection
  section_order: number;
  curriculum_id: string;
  created_at: string;
  is_prerequisite: boolean | null;
  // Automation properties
  automation?: boolean;
  automation_period?: 'days' | 'months';
  automation_days?: string[];
  automation_months?: string[] | Date[];
  automation_start_day?: string;
  automation_end_day?: string;
  automation_start_date?: string | Date;
  automation_end_date?: string | Date;
  automation_type?: 'automatic_suggestions' | 'video_schedules_for_trainers' | 'monthly_schedule' | 'webinar_schedules_for_students';
  materialSelected?: {userId: string | {_id: string, name?: string, email?: string}, materialId: string | {_id: string, title?: string, type?: string}, selectedAt?: string | Date}[];
}

export interface Curriculum {
  id: string;
  _id?: string; // MongoDB ObjectId
  name: string;
  sections_count: number;
  course_id?: string;
  created_from?: string | null;
  display: 'all' | 'trainer' | 'student' | 'none';
  created_at?: string;
  updated_at?: string;
  sections?: Section[]; // Populated sections with materials
}
