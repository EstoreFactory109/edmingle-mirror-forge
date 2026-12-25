import { ICurriculum, ICurriculumSection, ICurriculumMaterial } from "@/Types/Models.Types";
import { hasScheduleDateArrived, isScheduleDateActive, isDayScheduleActive } from "@/utils/istDateUtils";

/**
 * Normalize a user_id that may be a string, ObjectId, or populated user object
 */
const extractUserId = (uid: any): string => {
    if (!uid) return '';
    if (typeof uid === 'object' && uid._id) return uid._id.toString();
    return uid.toString();
};

/**
 * Filters materials by schedule/automation visibility for students.
 * Admins always see everything; trainers see everything except on
 * video_schedules_for_trainers sections (see below).
 *
 * Rules (dates compared by IST calendar day):
 * - webinar_schedules_for_students sections: ALWAYS hidden from students. These
 *   sections are delivered over WhatsApp by WebinarScheduleAutomationService,
 *   never rendered in the dashboard, and their materials carry a webinar link
 *   that must not reach a student in an API payload.
 * - monthly_schedule sections: a material is visible only when the requesting
 *   user has a user_display_dates entry whose display_date has arrived
 *   (and it stays visible afterwards).
 * - automate + schedule_type 'date' (fixed-date video schedules): visible only
 *   inside the 48-hour window starting at IST midnight of the scheduled day -
 *   the material disappears again once the window ends.
 * - automate + schedule_type 'day' (recurring weekday schedules): visible every
 *   scheduled IST weekday from midnight to midnight, hidden on other days. With
 *   schedule_week_interval N > 1, only every Nth week counted from the week of
 *   schedule_anchor_date (alternating videos).
 * - automate without a usable schedule (no date / no days): hidden.
 *
 * Visible materials are sanitized so students only ever receive their own
 * user_display_dates entry (never other students' schedules).
 *
 * @param materials - Materials to filter (mongoose docs or plain objects)
 * @param section - The section the materials belong to (for automation info)
 * @param userRole - User role ('admin', 'trainer', 'student')
 * @param userId - The requesting user's ID (may be undefined for anonymous)
 */
export function filterMaterialsBySchedule(
    materials: any[],
    section: any,
    userRole: string,
    userId?: string | null
): any[] {
    // Trainer video-schedule sections exist precisely so the trainer sees only the
    // video scheduled for the current day/date - so trainers are NOT exempt from the
    // schedule filter here. Every other automation type still shows trainers
    // everything, and admins always see everything (they configure the schedules).
    const isTrainerVideoSchedule = !!(section?.automation && section?.automation_type === 'video_schedules_for_trainers');

    if (userRole === 'admin' || (userRole === 'trainer' && !isTrainerVideoSchedule)) {
        return materials;
    }

    // Webinar-schedule sections are delivered over WhatsApp, never rendered: the
    // material carries a webinar link that must not reach a student in an API
    // payload. Admins and trainers returned above still see them to configure and
    // verify what is going out.
    if (section?.automation && section?.automation_type === 'webinar_schedules_for_students') {
        return [];
    }

    const isMonthlySchedule = !!(section?.automation && section?.automation_type === 'monthly_schedule');
    const requesterId = userId ? userId.toString() : '';
    const visible: any[] = [];

    for (const material of materials) {
        const mat = typeof material?.toObject === 'function' ? material.toObject() : material;
        const displayEntries = Array.isArray(mat.user_display_dates) ? mat.user_display_dates : [];

        if (isMonthlySchedule) {
            // Per-student schedule: hidden unless this user's display date has arrived
            const userEntry = requesterId
                ? displayEntries.find((entry: any) => extractUserId(entry?.user_id) === requesterId)
                : undefined;
            if (!userEntry || !userEntry.display_date) continue;
            if (!hasScheduleDateArrived(userEntry.display_date)) continue;
            visible.push({ ...mat, user_display_dates: [userEntry] });
            continue;
        }

        if (mat.automate === true) {
            if (mat.schedule_type === 'day') {
                // Day-wise: visible only on the scheduled IST weekday(s),
                // midnight to midnight, recurring every week
                if (!isDayScheduleActive(mat.schedule_days, new Date(), {
                    weekInterval: mat.schedule_week_interval,
                    anchorDate: mat.schedule_anchor_date
                })) continue;
            } else {
                // Date-wise: only visible inside its 48-hour window
                // (from IST midnight of the scheduled day; hidden again after)
                if (!mat.schedule_date || !isScheduleDateActive(mat.schedule_date)) continue;
            }
        }

        // Strip other users' schedule entries before returning to a student
        if (displayEntries.length > 0) {
            const ownEntries = requesterId
                ? displayEntries.filter((entry: any) => extractUserId(entry?.user_id) === requesterId)
                : [];
            visible.push({ ...mat, user_display_dates: ownEntries });
        } else {
            visible.push(mat);
        }
    }

    return visible;
}

/**
 * Filters curriculum items based on display settings and user role
 * @param items - Array of curriculum items (curriculum, section, or material)
 * @param userRole - User role ('admin', 'trainer', 'student')
 * @returns Filtered array of items
 */
export function filterByDisplay<T extends ICurriculum | ICurriculumSection | ICurriculumMaterial>(
    items: T[],
    userRole: string
): T[] {
    // Admin can see everything
    if (userRole === 'admin') {
        return items;
    }

    return items.filter(item => {
        // If display is 'all', everyone can see it
        if (item.display === 'all') {
            return true;
        }
        
        // If display is 'trainer', only trainers can see it
        if (item.display === 'trainer') {
            return userRole === 'trainer';
        }
        
        // If display is 'student', only students can see it
        if (item.display === 'student') {
            return userRole === 'student';
        }
        
        // If display is 'none', no one can see it (except admin, already handled above)
        if (item.display === 'none') {
            return false;
        }
        
        // Default to showing the item
        return true;
    });
}

/**
 * Filters a single curriculum item based on display settings and user role
 * @param item - Single curriculum item
 * @param userRole - User role ('admin', 'trainer', 'student')
 * @returns Whether the item should be visible
 */
export function shouldShowItem<T extends ICurriculum | ICurriculumSection | ICurriculumMaterial>(
    item: T,
    userRole: string
): boolean {
    // Admin can see everything
    if (userRole === 'admin') {
        return true;
    }

    // If display is 'all', everyone can see it
    if (item.display === 'all') {
        return true;
    }
    
    // If display is 'trainer', only trainers can see it
    if (item.display === 'trainer') {
        return userRole === 'trainer';
    }
    
    // If display is 'student', only students can see it
    if (item.display === 'student') {
        return userRole === 'student';
    }
    
    // If display is 'none', no one can see it (except admin, already handled above)
    if (item.display === 'none') {
        return false;
    }
    
    // Default to showing the item
    return true;
}

/**
 * Recursively filters curriculum with sections and materials based on display
 * settings and (for students) material schedule visibility
 * @param curriculum - Curriculum object with populated sections and materials
 * @param userRole - User role ('admin', 'trainer', 'student')
 * @param userId - The requesting user's ID (for per-user monthly schedules)
 * @returns Filtered curriculum object
 */
export function filterCurriculumHierarchy(
    curriculum: ICurriculum & {
        sections?: (ICurriculumSection & {
            materials?: ICurriculumMaterial[]
        })[]
    },
    userRole: string,
    userId?: string | null
): ICurriculum & {
    sections?: (ICurriculumSection & {
        materials?: ICurriculumMaterial[]
    })[]
} {
    // Filter the curriculum itself
    if (!shouldShowItem(curriculum, userRole)) {
        return null as any;
    }

    // Filter sections
    if (curriculum.sections) {
        const populatedSections = curriculum.sections as any[];
        const filteredSections = populatedSections
            .filter((section: any) => shouldShowItem(section, userRole))
            .map((section: any) => {
                // Filter materials within each section
                if (section.materials) {
                    const displayFiltered = section.materials.filter((material: any) =>
                        shouldShowItem(material, userRole)
                    );
                    // Hide materials whose schedule date hasn't arrived (students only)
                    const filteredMaterials = filterMaterialsBySchedule(displayFiltered, section, userRole, userId);
                    return {
                        ...section,
                        materials: filteredMaterials
                    };
                }
                return section;
            });

        return {
            ...curriculum,
            sections: filteredSections
        } as any;
    }

    return curriculum;
}
