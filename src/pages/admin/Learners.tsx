
import * as React from 'react';
import { useState, useEffect } from 'react';
import { ChevronDown, Search, Download, Filter, MoreVertical, UserPlus, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

interface Learner {
  id: string;
  name: string;
  first_name: string;
  last_name: string;
  email: string;
  contact: string;
  date: string;
  status: string;
  regNo: string;
}

const Learners: React.FC = () => {
  const navigate = useNavigate();
  const [selectAll, setSelectAll] = useState(false);
  const [selected, setSelected] = useState<{[key: string]: boolean}>({});
  const [learners, setLearners] = useState<Learner[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [learnerToDelete, setLearnerToDelete] = useState<string | null>(null);
  const [bulkAction, setBulkAction] = useState<string | null>(null);
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false);

  // Fetch learners from the database
  useEffect(() => {
    fetchLearners();
  }, []);

  const fetchLearners = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'student')
        .order('created_at', { ascending: false });
      
      if (error) {
        console.error('Error fetching learners:', error);
        toast('Failed to load learners');
        return;
      }

      const formattedLearners = data?.map(user => ({
        id: user.id,
        name: `${user.first_name} ${user.last_name}`,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email || '',
        contact: user.contact_number || '',
        date: new Date(user.created_at).toLocaleString('en-US', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        status: 'REGISTERED',
        regNo: user.id.substring(0, 8),
      })) || [];

      setLearners(formattedLearners);
    } catch (error) {
      console.error('Unexpected error:', error);
      toast('An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  // Filter learners based on search term
  const filteredLearners = learners.filter(
    learner => 
      learner.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      learner.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      learner.contact.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Handle bulk selection
  React.useEffect(() => {
    if (selectAll) {
      const all = {};
      learners.forEach(l => { all[l.id] = true; });
      setSelected(all);
    } else {
      setSelected({});
    }
  }, [selectAll, learners]);

  // Handle bulk actions
  const handleBulkAction = (action: string) => {
    setBulkAction(action);
    if (action === 'delete') {
      setShowBulkDeleteDialog(true);
    }
  };

  // Execute bulk delete
  const executeBulkDelete = async () => {
    const selectedIds = Object.keys(selected).filter(id => selected[id]);
    if (selectedIds.length === 0) {
      toast('No learners selected');
      setShowBulkDeleteDialog(false);
      return;
    }

    try {
      // Delete learners (This will cascade to delete auth users due to RLS policies)
      const { error } = await supabase
        .from('profiles')
        .delete()
        .in('id', selectedIds);

      if (error) {
        console.error('Error deleting learners:', error);
        toast('Failed to delete learners');
        return;
      }

      toast(`Successfully deleted ${selectedIds.length} learners`);
      fetchLearners();
      setSelected({});
      setSelectAll(false);
    } catch (error) {
      console.error('Unexpected error:', error);
      toast('An unexpected error occurred');
    } finally {
      setShowBulkDeleteDialog(false);
    }
  };

  // Handle deleting a single learner
  const handleDeleteLearner = (id: string) => {
    setLearnerToDelete(id);
    setShowDeleteDialog(true);
  };

  // Execute delete for a single learner
  const executeDelete = async () => {
    if (!learnerToDelete) return;

    try {
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', learnerToDelete);

      if (error) {
        console.error('Error deleting learner:', error);
        toast('Failed to delete learner');
        return;
      }

      toast('Learner deleted successfully');
      fetchLearners();
    } catch (error) {
      console.error('Unexpected error:', error);
      toast('An unexpected error occurred');
    } finally {
      setShowDeleteDialog(false);
      setLearnerToDelete(null);
    }
  };

  // Export learners data as CSV
  const exportToCSV = () => {
    const headers = ['Name', 'Email', 'Contact', 'Date Added', 'Status', 'Registration No.'];
    const data = filteredLearners.map(l => ([
      l.name,
      l.email,
      l.contact,
      l.date,
      l.status,
      l.regNo
    ]));
    
    const csvContent = [
      headers.join(','),
      ...data.map(row => row.join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `learners_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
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
          <span className="bg-gray-200 text-gray-700 text-xs px-2 py-0.5 rounded-full font-bold">{filteredLearners.length}</span>
        </div>
        
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-gray-400"><Search className="h-4 w-4" /></span>
            <input
              type="text"
              placeholder="Search by Name, Email, Mobile..."
              className="pl-9 pr-4 py-2 rounded-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 min-w-[200px]"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
          
          <div className="relative">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50">
                  Bulk Actions <ChevronDown className="h-4 w-4 ml-2" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => handleBulkAction('delete')}>Delete Selected</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          
          <button 
            className="flex items-center bg-blue-600 text-white px-4 py-2 rounded-md shadow hover:bg-blue-700 transition"
            onClick={() => navigate('/admin/new-enrollment')}
          >
            <UserPlus className="h-4 w-4 mr-2" /> Add Learner(s)
          </button>
          
          <button 
            className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-blue-600 hover:bg-blue-50"
            onClick={exportToCSV}
          >
            <Download className="h-4 w-4 mr-2" /> Export
          </button>
          
          <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50">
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
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">Loading learners...</td>
              </tr>
            ) : filteredLearners.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  {searchTerm ? 'No learners match your search.' : 'No learners found. Add some learners to get started.'}
                </td>
              </tr>
            ) : (
              filteredLearners.map(l => (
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
                  <td className="px-4 py-3">
                    <div>{l.email}</div>
                    <div>{l.contact}</div>
                  </td>
                  <td className="px-4 py-3">{l.date}</td>
                  <td className="px-4 py-3">
                    <span className="bg-blue-100 text-blue-600 text-xs px-3 py-1 rounded-full font-bold">{l.status}</span>
                  </td>
                  <td className="px-4 py-3">{l.regNo}</td>
                  <td className="px-4 py-3">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="p-2 rounded hover:bg-gray-100">
                          <MoreVertical className="h-4 w-4 text-gray-500" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem>View Details</DropdownMenuItem>
                        <DropdownMenuItem>Edit</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleDeleteLearner(l.id)} className="text-red-600">
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
          {filteredLearners.length > 0 ? 
            `1-${filteredLearners.length} of ${filteredLearners.length} items` : 
            '0 items'}
        </div>
        
        {filteredLearners.length > 0 && (
          <div className="flex items-center gap-2">
            <button className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center">1</button>
          </div>
        )}
        
        <div className="flex items-center gap-2 ml-auto">
          <span className="text-sm text-gray-500">50 / page</span>
          <ChevronDown className="h-4 w-4 text-gray-400" />
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Learner</DialogTitle>
          </DialogHeader>
          <p className="py-4">Are you sure you want to delete this learner? This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>Cancel</Button>
            <Button variant="destructive" onClick={executeDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Delete Confirmation Dialog */}
      <Dialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Selected Learners</DialogTitle>
          </DialogHeader>
          <p className="py-4">
            Are you sure you want to delete {Object.values(selected).filter(Boolean).length} selected learners? 
            This action cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBulkDeleteDialog(false)}>Cancel</Button>
            <Button variant="destructive" onClick={executeBulkDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Learners;
