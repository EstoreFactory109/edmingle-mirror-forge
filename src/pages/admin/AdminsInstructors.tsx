
import * as React from 'react';
import { useState, useEffect } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { ChevronDown, Search, Download, MoreVertical, UserPlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/components/ui/use-toast';

type Instructor = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  created_at: string;
  contact_number?: string;
  branch?: string;
};

const AdminsInstructors: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [adminInstructors, setAdminInstructors] = useState<Instructor[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchAdminInstructors();
  }, []);

  const fetchAdminInstructors = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .in('role', ['admin', 'trainer'])
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching admins and instructors:', error);
        toast({
          title: "Error",
          description: "Could not load admins and instructors",
          variant: "destructive",
        });
        return;
      }

      setAdminInstructors(data || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredAdminInstructors = adminInstructors.filter(
    (person) =>
      person.first_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      person.last_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      person.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      person.contact_number?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AdminLayout>
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-2">
          <h1 className="text-2xl font-bold text-gray-900">Admins & Instructors</h1>
          <p className="text-gray-500 mt-1 text-base">Create and manage users with different roles on the platform</p>
        </div>
        {/* Action Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div className="flex items-center gap-2">
            <button className="flex items-center text-blue-600 font-medium px-3 py-2 rounded hover:bg-blue-50 transition">
              Active Users <ChevronDown className="ml-2 h-4 w-4" />
            </button>
            <span className="bg-gray-200 text-gray-700 text-xs px-2 py-0.5 rounded-full font-bold">
              {filteredAdminInstructors.length}
            </span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-gray-400"><Search className="h-4 w-4" /></span>
              <input
                type="text"
                placeholder="search by Name, Email, Mobile..."
                className="pl-9 pr-4 py-2 rounded-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 min-w-[300px]"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <button className="flex items-center bg-blue-600 text-white px-4 py-2 rounded-md shadow hover:bg-blue-700 transition ml-2">
              <UserPlus className="h-4 w-4 mr-2" /> Add Instructor
            </button>
            <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 ml-2">
              <Download className="h-4 w-4 mr-2" /> Export
            </button>
          </div>
        </div>
        {/* Table */}
        <div className="bg-white rounded-lg shadow p-0 overflow-x-auto border border-gray-100">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-[#f5f5f5]">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-8">Sr</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact Details</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date added</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Branch</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">Loading...</td>
                </tr>
              ) : filteredAdminInstructors.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    {searchQuery ? "No admins or instructors match your search" : "No admins or instructors found"}
                  </td>
                </tr>
              ) : (
                filteredAdminInstructors.map((person, index) => (
                  <tr key={person.id} className="border-b hover:bg-gray-50 transition">
                    <td className="px-4 py-3 text-blue-600 font-semibold">{index + 1}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {person.first_name} {person.last_name}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-3 py-1 rounded-full font-bold ${
                        person.role === 'admin' ? 'bg-red-100 text-red-500' : 
                        person.role === 'trainer' ? 'bg-blue-100 text-blue-500' : 
                        'bg-green-100 text-green-500'
                      }`}>
                        {person.role.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div>{person.email}</div>
                      <div>{person.contact_number || "N/A"}</div>
                    </td>
                    <td className="px-4 py-3">
                      {new Date(person.created_at).toLocaleDateString('en-US', { 
                        year: 'numeric', 
                        month: 'short', 
                        day: 'numeric' 
                      })}
                    </td>
                    <td className="px-4 py-3">{person.branch || "N/A"}</td>
                    <td className="px-4 py-3">
                      <button className="p-2 rounded hover:bg-gray-100">
                        <MoreVertical className="h-4 w-4 text-gray-500" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {/* Pagination */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between mt-6 gap-4">
          <div className="text-sm text-gray-500">
            {filteredAdminInstructors.length === 0 ? "0-0 of 0" : `1-${filteredAdminInstructors.length} of ${filteredAdminInstructors.length}`} items
          </div>
          <div className="flex items-center gap-2">
            <button className="w-8 h-8 rounded-full border border-blue-600 text-blue-600 font-bold flex items-center justify-center">1</button>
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

export default AdminsInstructors;
