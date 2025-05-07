
import AdminLayout from "@/components/admin/AdminLayout";

const Courses = () => {
  return (
    <AdminLayout>
      <h1 className="text-2xl font-bold">Courses Management</h1>
      <p className="mt-4 text-gray-600">
        This page will allow administrators to manage courses, including creating new courses, 
        editing existing ones, and managing course content.
      </p>
      {/* Course management components will be added in the future */}
    </AdminLayout>
  );
};

export default Courses;
