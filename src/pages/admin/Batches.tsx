
import AdminLayout from "@/components/admin/AdminLayout";

const Batches = () => {
  return (
    <AdminLayout>
      <h1 className="text-2xl font-bold">Batches Management</h1>
      <p className="mt-4 text-gray-600">
        This page will allow administrators to manage course batches, including scheduling classes, 
        assigning instructors, and managing Zoom meetings.
      </p>
      {/* Batch management components will be added in the future */}
    </AdminLayout>
  );
};

export default Batches;
