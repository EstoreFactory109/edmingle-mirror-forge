import {Document, ObjectId, Types} from "mongoose"

// User/Profile interface
export interface IUser extends Document{
    _id:string;
    first_name:string;
    last_name:string;
    email:string;
    phone:string;
    role:string;
    password?:string; // Made optional since it's conditional
    otp?:string;
    otp_expiry?:Date;
    verified?:boolean;
    googleId?:string; // Added Google ID field
    status?:string;
    pregnancy_stage?:string;
    trimester?:string; // Only required when pregnancy_stage is "Pregnant"
    due_date?:Date; // Expected delivery date; relevant when pregnancy_stage is "Pregnant"
    address?:string;
    pincode?:string;
    medical_conditions?:string;
    work_profession?:string;
    current_pregnancy_week?:number; // Optional; relevant when pregnancy_stage is "Pregnant"
    createdAt?:Date;
    updatedAt?:Date;
    courses?:string[] | ICourse[]; // Array of course ObjectIds or populated course objects
}

// Optional extra profile details collected at signup (separate from the core fields).
export interface IStudentExtraInfo {
    address?: string;
    pincode?: string;
    medical_conditions?: string;
    work_profession?: string;
    current_pregnancy_week?: number;
}

// Categories interface
export interface ICategory extends Document{
    _id:string;
    name:string;
    description?:string;
    courses:string[]; // Array of course ObjectIds
    createdAt?:Date;
    updatedAt?:Date;
}

// Courses interface
export interface ICourse extends Document{
    _id:string;
    title:string;
    description:string;
    image_url?:string;
    duration_hours:number;
    created_by?:string; // references profiles.id
    category?:string; // references categories.id
    is_published:boolean;
    hidden:boolean; // If true, course is hidden from public and can only be accessed by admin-enrolled students
    hidden_from?:'all' | 'students' | 'trainers'; // Who a hidden course is hidden from (default 'all'). Only meaningful when hidden === true.
    free_trial?:boolean; // If true, users can start a one-time 7-day free trial
    categories?:string[]; // Array of category ObjectIds
    curriculums?:string[]; // Array of curriculum ObjectIds
    types:'live' | 'video' | 'webinar';
    price:IPricing[];
    who_is_suitable_for?:string;
    program_structure?:string;
    intro_video_url?:string; // YouTube link shown on the course purchase page
    createdAt?:Date;
    updatedAt?:Date;
    trainers?:string[]; // Array of trainer ObjectIds
}


// Batch Recording interface
export interface IBatchRecording {
    _id?: string;
    recording_url: string;
    recording_password?: string;
    recorded_at: Date;
    expires_at: Date;
}

// Batches interface
export interface IBatch extends Document{
    _id:string;
    course_id:ObjectId; // references courses.id
    title:string;
    start_date:Date;
    end_date:Date;
    max_students:number;
    students?:ObjectId[]; // references profiles.id
    trainer_id?:ObjectId; // references profiles.id
    schedule?: ObjectId[]; // references batch_schedules.id
    zoom_meeting_id?:string;
    zoom_meeting_password?:string;
    zoom_recurring_meeting_id?:string;
    zoom_recurring_meeting_settings?:any; // jsonb
    zoom_join_url?:string;
    zoom_start_url?:string;
    zoom_meeting_recording_url?:string; // Legacy field
    zoom_meeting_recording_password?:string; // Legacy field
    recordings?: IBatchRecording[]; // New recordings array
    createdAt?:Date;
    updatedAt?:Date;
}

// Batch Schedules interface
export interface IBatchSchedule extends Document{
    _id:string;
    batch_id:ObjectId; // references batches.id
    day_of_week:number; // 0=Sunday, 1=Monday, etc.
    start_time:string; // time format
    end_time:string; // time format
    emailforTheMeeting?:string;
    webinar_link?:string;
    // 'single'   -> webinar_link is the webinar itself (WebinarJam registration URL)
    // 'multiple' -> webinar_link is a page listing several webinars for this slot
    // Decides which MSG91 template / button base the reminder uses.
    webinar_link_mode?:'single'|'multiple';
    createdAt?:Date;
    updatedAt?:Date;
}

// Curriculum interface
export interface ICurriculum extends Document{
    _id:string;
    course_id:Types.ObjectId; // references courses.id
    name:string;
    created_from?:string;
    sections:Types.ObjectId[];
    sections_count:number;
    display:'all' | 'trainer' | 'student' | 'none';
    createdAt?:Date;
    updatedAt?:Date;
}

// Automation type enum
export type AutomationType = 'automatic_suggestions' | 'video_schedules_for_trainers' | 'monthly_schedule' | 'webinar_schedules_for_students';

// Which MSG91 webinar template a link uses. Mirrors IBatchSchedule.webinar_link_mode:
// 'single' -> the webinar itself, 'multiple' -> a page listing several webinars.
export type WebinarLinkModeType = 'single' | 'multiple';

// User display date sub-document interface
export interface IUserDisplayDate {
    user_id: ObjectId; // references profiles.id
    display_date: Date; // Date when material should be displayed for this user
}

// Curriculum Sections interface
export interface ICurriculumSection extends Document{
    _id:string;
    curriculum_id:ObjectId; // references curriculum.id
    name:string;
    description?:string;
    is_prerequisite:boolean;
    section_order:number;
    materials:ObjectId[]; // Array of curriculum material ObjectIds
    display:'all' | 'trainer' | 'student' | 'none';
    automation?:boolean; // Whether automation is enabled for this section
    automation_period?:'days' | 'months'; // Period type for automation
    automation_days?:string[]; // Array of day names (e.g., ['Sunday', 'Monday'])
    automation_months?:Date[]; // Array of dates representing months
    automation_start_day?:string; // Start day name when period is 'days'
    automation_end_day?:string; // End day name when period is 'days'
    automation_start_date?:Date; // Start date when period is 'months'
    automation_end_date?:Date; // End date when period is 'months'
    automation_type?:AutomationType; // Type of automation
    materialSelected?:{userId: ObjectId, materialId: ObjectId, selectedAt: Date}[]; // Array of user-material selections with per-user timestamps
    createdAt?:Date;
    updatedAt?:Date;
}

// Curriculum Materials interface
export interface ICurriculumMaterial extends Document{
    _id:string;
    section_id:ObjectId; // references curriculum_sections.id
    title:string;
    description?:string;
    type:string; // 'video', 'document', 'quiz', etc.
    url?:string;
    content?:string;
    is_required:boolean;
    material_order:number;
    display:'all' | 'trainer' | 'student' | 'none';
    automate:boolean; // Whether automation is enabled for this material
    schedule_type?:'date' | 'day'; // 'date' = fixed date (48h window), 'day' = recurring weekday(s)
    schedule_date?:Date; // Schedule date (required when automate is true and schedule_type is 'date')
    schedule_days?:string[]; // IST weekdays for day-wise automation (e.g. ['monday', 'thursday'])
    automation_type?:AutomationType; // Type of automation
    user_display_dates?:IUserDisplayDate[]; // Array of user-specific display dates
    // --- webinar_schedules_for_students ---------------------------------------
    // Deliberately separate from the automate/schedule_* fields above, which
    // belong to video_schedules_for_trainers (dashboard visibility). These drive
    // a WhatsApp send instead, and nothing here is read by the display filter.
    webinar_link?:string; // Webinar URL sent to students over WhatsApp
    webinar_link_mode?:WebinarLinkModeType; // Which approved MSG91 template to use
    webinar_schedule_type?:'date' | 'day'; // 'date' = one-off calendar date, 'day' = recurring weekday(s)
    webinar_schedule_date?:Date; // Send date when webinar_schedule_type is 'date'
    webinar_schedule_days?:string[]; // IST weekdays when webinar_schedule_type is 'day'
    webinar_sent_date?:number; // IST YYYYMMDD of the last send — per-day dedup stamp
    webinar_sent_student_ids?:ObjectId[]; // Students already sent to on webinar_sent_date
    createdAt?:Date;
    updatedAt?:Date;
}

// Pricing Plans interface
export interface IPricingPlan extends Document{
    _id:string;
    course_id:ObjectId; // references courses.id
    name:string;
    price:number;
    currency:string;
    is_active:boolean;
    expiry_duration?:string;
    expiry_unit?:string;
    type?:string;
    createdAt?:Date;
    updatedAt?:Date;
}

// Enrollments interface
export interface IEnrollment extends Document{
    _id:string;
    student_id:ObjectId; // references profiles.id
    course_id:ObjectId; // references courses.id
    pricing_plan_id?:ObjectId; // references pricing_plans.id (optional)
    status:string; // 'pending', 'active', 'completed', 'cancelled', 'suspended', 'inactive'
    payment_status:string; // 'pending', 'paid', 'failed', 'refunded', 'unpaid'
    payment_intent_id?:string;
    payment_id?:string;
    expire_date?:Date; // Date when enrollment expires
    is_trial?:boolean; // True for 7-day free-trial enrollments (not yet purchased)
    trial_reminders_sent?:string[]; // Which trial purchase reminders have been sent: 'day4' | 'day6' | '3h'
    renewal_expired_reminders_sent?:string[]; // Which post-expiry renewal reminders have been sent: '1d' | '3d' | '7d'
    createdAt?:Date;
    updatedAt?:Date;
}

// Payments interface
export interface IPayment extends Document{
    _id:string;
    enrollment_id?:ObjectId; // references enrollments.id (optional during payment)
    temporary_enrollment_id?:string; // temporary ID used during checkout
    student_id?:ObjectId; // references profiles.id
    amount:number;
    currency:string;
    payment_method:string;
    status:string; // 'pending', 'completed', 'failed', 'refunded'
    razorpay_payment_id?:string;
    razorpay_order_id?:string;
    createdAt?:Date;
    updatedAt?:Date;
    
    // Instance methods
    markCompleted(razorpayPaymentId?: string, razorpayOrderId?: string): Promise<IPayment>;
    markFailed(): Promise<IPayment>;
    markRefunded(): Promise<IPayment>;
}

// Payment Transactions interface
export interface IPaymentTransaction extends Document{
    _id:string;
    user_id:string;
    amount:number;
    currency:string;
    status:string;
    payment_method:string;
    transaction_id?:string;
    razorpay_order_id?:string; // links the transaction to its Razorpay order
    payment_date:Date;
    createdAt?:Date;
    updatedAt?:Date;

    // Instance methods
    markCompleted(transactionId?: string): Promise<IPaymentTransaction>;
    markFailed(): Promise<IPaymentTransaction>;
    markRefunded(): Promise<IPaymentTransaction>;
    markCancelled(): Promise<IPaymentTransaction>;
}


export interface IZoomMeeting extends Document{
    _id:string;
    uuid:string;
    batch_id:ObjectId; // references batches.id
    course_id:ObjectId; // references courses.id
    host_id:string;
    host_email:string;
    meeting_id:string;
    meeting_password:string;
    meeting_url:string;
    meeting_start_url:string;
    createdAt?:Date;
    updatedAt?:Date;
}

/** Zoom type 3 — recurring meeting with no fixed time (persistent room). */
export interface IPermanentZoomMeetingSettings {
    join_before_host: boolean;
    mute_upon_entry: boolean;
    waiting_room: boolean;
    private_meeting: boolean;
    auto_recording: "none" | "local" | "cloud";
}

export interface IPermanentZoomMeeting extends Document {
    _id: string;
    uuid: string;
    meeting_id: string;
    host_id: string;
    host_email: string;
    topic: string;
    type: number;
    status?: string;
    timezone: string;
    agenda?: string;
    join_url: string;
    start_url: string;
    password: string;
    encrypted_password?: string;
    settings: IPermanentZoomMeetingSettings;
    zoom_created_at: Date;
    is_active: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface IAttendance extends Document {
    _id:string;
    user_id:string;
    name:string;
    user_email:string;
    join_time:Date;
    leave_time:Date;
    duration:number;
    failover:boolean;
    status:string;
    createdAt?:Date;
    updatedAt?:Date;
}

export interface IAttendanceParent extends Document{
    _id:string;
    batch_id:ObjectId; // references batches.id
    attendance_date:Date;
    attendance:IAttendance[]; // references attendance.id
    createdAt?:Date;
    updatedAt?:Date;
}

export interface IPricing extends Document{
    _id:string;
    duration:number;
    durationType:'daily' | 'weekly' | 'monthly';
    amount:number;
    createdAt?:Date;
    updatedAt?:Date;
}

// SubBatch interface
export interface ISubBatch extends Document{
    _id:string;
    batchId:ObjectId; // references batches.id
    startDate:Date;
    endDate:Date;
    studentId:ObjectId[]; // Array of student ObjectIds, references profiles.id
    schedule?:ObjectId[]; // Array of schedule ObjectIds, references batch_schedules.id (automatically fetched from batch)
    createdAt?:Date;
    updatedAt?:Date;
}

// Material Selection Entry interface (for history tracking)
export interface IMaterialSelectionEntry {
    materialId: ObjectId;
    selectedAt: Date;
}

// User Material Selection History interface
export interface IUserMaterialSelectionHistory extends Document {
    _id: string;
    userId: ObjectId; // references profiles.id
    sectionId: ObjectId; // references curriculum_sections.id
    selections: IMaterialSelectionEntry[]; // Array of material selections with timestamps
    createdAt?: Date;
    updatedAt?: Date;
}

// Extra Class Recording interface
export interface IExtraClassRecording {
    _id?: string;
    recording_url: string;
    recording_password?: string;
    recorded_at: Date;
    expires_at: Date;
}

// Combination rules for permanent (recurring) extra classes.
// Cadence (WEEKLY/MONTHLY) × distribution (ALL/ALTERNATE/PER_DAY).
// "MONTHLY" = the first occurrence of each chosen weekday within each calendar month.
export type ExtraClassRecurrenceRule =
    | 'WEEKLY_ALL' | 'WEEKLY_ALTERNATE' | 'WEEKLY_PER_DAY'
    | 'MONTHLY_ALL' | 'MONTHLY_ALTERNATE' | 'MONTHLY_PER_DAY';

// A single timing (start + end) within a recurrence rule.
export interface IExtraClassTiming {
    start_time: string; // HH:MM (24-hour)
    end_time: string;   // HH:MM (24-hour)
}

// Recurrence rule stored on a permanent-class TEMPLATE (never on temporary docs or occurrences).
export interface IExtraClassRecurrence {
    days: number[];               // weekdays 0-6 (Sun=0), 1-7 entries
    timings: IExtraClassTiming[]; // 1-2 timings
    rule: ExtraClassRecurrenceRule;
    anchor_date: Date;            // defines week/month parity phase (= creation day)
}

// Extra Class interface (for supplementary/one-time classes)
export interface IExtraClass extends Document {
    _id: string;
    // Concrete session date. Present on temporary classes and permanent OCCURRENCES;
    // absent on a permanent TEMPLATE (which is undated and only carries `recurrence`).
    date?: Date;
    start_time?: string; // HH:MM format (24-hour) — absent on templates
    end_time?: string; // HH:MM format (24-hour) — absent on templates
    trainer_id: ObjectId; // references profiles.id
    student_id: ObjectId[]; // Array of student ObjectIds, references profiles.id
    batch_ids?: ObjectId[]; // Optional; batches used to suggest students (multi-batch selection)
    // Temporary vs permanent. Permanent TEMPLATE = class_type 'permanent' + no parent.
    // Permanent OCCURRENCE = class_type 'permanent' + parent_extra_class_id set + has date.
    class_type?: 'temporary' | 'permanent';
    parent_extra_class_id?: ObjectId | null; // set on generated occurrences → their template
    recurrence?: IExtraClassRecurrence; // only on permanent templates
    // Permanent student-list resolution. Dynamic modes re-resolve current members per occurrence.
    student_selection_mode?: 'all' | 'batch' | 'course' | 'manual';
    selection_course_ids?: ObjectId[]; // used when student_selection_mode = 'course'
    qa_form_enabled?: boolean; // permanent: send a Q&A question-form WhatsApp 2 days before
    qa_form_link?: string;     // the Google-Form URL shared in that message
    qa_reminder_sent?: boolean; // occurrence dedupe flag for the Q&A reminder
    zoom_meeting_id?: string;
    zoom_meeting_password?: string;
    zoom_join_url?: string;
    zoom_start_url?: string;
    emailForTheMeeting?: string; // Email used for Zoom meeting — absent on templates
    recordings?: IExtraClassRecording[]; // Recordings array
    createdAt?: Date;
    updatedAt?: Date;
}
