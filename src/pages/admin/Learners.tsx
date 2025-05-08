import * as React from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { ChevronDown, Search, Download, Filter, MoreVertical } from 'lucide-react';

const Learners: React.FC = () => {
  const [selectAll, setSelectAll] = React.useState(false);
  const [selected, setSelected] = React.useState<{[key: string]: boolean}>({});

  // Sample data
  const learners = [
    {
      id: '1',
      name: 'ejm Test account for android',
      contact: '8698',
      date: '8th May 2025, 03:13 PM',
      status: 'REGISTERED',
      regNo: '1',
    },
  ];

  React.useEffect(() => {
    if (selectAll) {
      const all = {};
      learners.forEach(l => { all[l.id] = true; });
      setSelected(all);
    } else {
      setSelected({});
    }
  }, [selectAll]);

  return (
    <AdminLayout>
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Learners</h1>
          <p className="text-gray-500 mt-1">Create and manage learners for your branches.</p>
        </div>
        {/* Action Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div className="flex items-center gap-2">
            <button className="flex items-center text-blue-600 font-medium px-3 py-2 rounded hover:bg-blue-50 transition">
              All Learners <ChevronDown className="ml-2 h-4 w-4" />
            </button>
            <span className="bg-gray-200 text-gray-700 text-xs px-2 py-0.5 rounded-full font-bold">01</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-gray-400"><Search className="h-4 w-4" /></span>
              <input
                type="text"
                placeholder="Search by Name, Email, M..."
                className="pl-9 pr-4 py-2 rounded-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 min-w-[200px]"
              />
            </div>
            <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 ml-2">
              Bulk Actions <ChevronDown className="h-4 w-4 ml-2" />
            </button>
            <button className="flex items-center bg-blue-600 text-white px-4 py-2 rounded-md shadow hover:bg-blue-700 transition ml-2">
              + Add Learner(s)
            </button>
            <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-blue-600 hover:bg-blue-50 ml-2">
              <Download className="h-4 w-4 mr-2" /> Export
            </button>
            <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 ml-2">
              <Filter className="h-4 w-4 mr-2" /> Filters
            </button>
          </div>
        </div>
        {/* Table */}
        <div className="bg-white rounded-lg shadow p-0 overflow-x-auto border border-gray-100">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-[#f5f5f5]">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-8">
                  <input
                    type="checkbox"
                    checked={selectAll}
                    onChange={e => setSelectAll(e.target.checked)}
                    className="accent-blue-600 w-4 h-4 rounded"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Learner's Name</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact Details</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date Added</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Registration no.</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {learners.map(l => (
                <tr key={l.id} className="border-b hover:bg-gray-50 transition">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={!!selected[l.id]}
                      onChange={e => setSelected(s => ({ ...s, [l.id]: e.target.checked }))}
                      className="accent-blue-600 w-4 h-4 rounded"
                    />
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-900">{l.name}</td>
                  <td className="px-4 py-3">{l.contact}</td>
                  <td className="px-4 py-3">{l.date}</td>
                  <td className="px-4 py-3">
                    <span className="bg-blue-100 text-blue-600 text-xs px-3 py-1 rounded-full font-bold">{l.status}</span>
                  </td>
                  <td className="px-4 py-3">{l.regNo}</td>
                  <td className="px-4 py-3">
                    <button className="p-2 rounded hover:bg-gray-100">
                      <MoreVertical className="h-4 w-4 text-gray-500" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Pagination */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between mt-6 gap-4">
          <div className="text-sm text-gray-500">1-1 of 1 items</div>
          <div className="flex items-center gap-2">
            <button className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center">1</button>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-sm text-gray-500">50 / page</span>
            <ChevronDown className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default Learners; 