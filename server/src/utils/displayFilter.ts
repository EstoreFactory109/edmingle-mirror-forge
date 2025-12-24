import { ICurriculum, ICurriculumSection, ICurriculumMaterial } from "@/Types/Models.Types";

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
 * Recursively filters curriculum with sections and materials based on display settings
 * @param curriculum - Curriculum object with populated sections and materials
 * @param userRole - User role ('admin', 'trainer', 'student')
 * @returns Filtered curriculum object
 */
export function filterCurriculumHierarchy(
    curriculum: ICurriculum & { 
        sections?: (ICurriculumSection & { 
            materials?: ICurriculumMaterial[] 
        })[] 
    },
    userRole: string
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
                    const filteredMaterials = section.materials.filter((material: any) => 
                        shouldShowItem(material, userRole)
                    );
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
