
import React from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { CurriculumEditor } from '@/components/admin/curriculum/CurriculumEditor';

const CurriculumDetail = () => {
  return (
    <AdminLayout>
      <CurriculumEditor />
    </AdminLayout>
  );
};

export default CurriculumDetail;
