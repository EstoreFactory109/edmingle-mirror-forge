
import AdminLayout from "@/components/admin/AdminLayout";

const Payments = () => {
  return (
    <AdminLayout>
      <h1 className="text-2xl font-bold">Payments Management</h1>
      <p className="mt-4 text-gray-600">
        This page will allow administrators to view and manage payments, including payment status,
        refunds, and payment history.
      </p>
      {/* Payment management components will be added in the future */}
    </AdminLayout>
  );
};

export default Payments;
