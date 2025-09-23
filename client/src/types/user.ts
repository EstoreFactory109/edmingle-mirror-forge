
export type User = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: 'student' | 'trainer' | 'admin';
  created_at: string;
};
