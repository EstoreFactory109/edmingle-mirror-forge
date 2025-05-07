
import AdminLayout from "@/components/admin/AdminLayout";

const Settings = () => {
  return (
    <AdminLayout>
      <h1 className="text-2xl font-bold">System Settings</h1>
      <p className="mt-4 text-gray-600">
        This page will allow administrators to configure system settings, including payment gateways,
        email notifications, and other system-wide configurations.
      </p>
      {/* Settings components will be added in the future */}
    </AdminLayout>
  );
};

export default Settings;
