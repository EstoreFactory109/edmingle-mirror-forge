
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
  created_at: string;
  updated_at?: string;
}

export interface Section {
  id: string;
  name: string;
  description: string;
  order: number;
  isPrerequisite: boolean;
  materials: Material[];
}

export interface Curriculum {
  id: string;
  name: string;
  sections_count: number;
  course_id?: string;
  created_from?: string | null;
  created_at?: string;
  updated_at?: string;
}
