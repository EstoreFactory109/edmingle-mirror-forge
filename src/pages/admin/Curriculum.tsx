
import * as React from 'react';
import { Plus, Search, Folder } from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';

const Curriculum: React.FC = () => {
  return (
    <AdminLayout>
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Curriculum</h1>
          <p className="text-gray-500 mt-1">Manage all your course curriculum in one place.</p>
        </div>
        {/* Tabs and Actions */}
        <div className="flex items-center justify-between border-b pb-2 mb-6">
          <div className="flex space-x-6">
            <button className="text-blue-600 font-semibold border-b-2 border-blue-600 pb-2">All Curriculum</button>
          </div>
          <div className="flex items-center space-x-3 ml-auto">
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-gray-400"><Search className="h-4 w-4" /></span>
              <input
                type="text"
                placeholder="Search"
                className="pl-9 pr-4 py-2 rounded-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
                style={{ minWidth: 200 }}
              />
            </div>
            <button className="flex items-center bg-blue-600 text-white px-4 py-2 rounded-md shadow hover:bg-blue-700 transition ml-2">
              <Plus className="h-4 w-4 mr-2" />
              Add Curriculum
            </button>
          </div>
        </div>
        {/* Table */}
        <div className="bg-white rounded-lg shadow p-0 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">Sr.</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Curriculum Name</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Content</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {/* Empty state */}
              <tr>
                <td colSpan={4} className="py-16 text-center">
                  <Folder className="mx-auto h-12 w-12 text-gray-300 mb-4" strokeWidth={1.5} />
                  <div className="text-gray-400 text-lg font-medium">No data</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
};

export default Curriculum;
