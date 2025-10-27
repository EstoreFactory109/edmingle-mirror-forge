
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
  display: 'all' | 'trainer' | 'none';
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
  display: 'all' | 'trainer' | 'none';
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
  display: 'all' | 'trainer' | 'none';
  // Add properties to maintain compatibility with CurriculumSection
  section_order: number;
  curriculum_id: string;
  created_at: string;
  is_prerequisite: boolean | null;
}

export interface Curriculum {
  id: string;
  _id?: string; // MongoDB ObjectId
  name: string;
  sections_count: number;
  course_id?: string;
  created_from?: string | null;
  display: 'all' | 'trainer' | 'none';
  created_at?: string;
  updated_at?: string;
  sections?: Section[]; // Populated sections with materials
}
