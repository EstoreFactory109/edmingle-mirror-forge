
import * as React from 'react';
import { useState, useEffect } from 'react';
import { ChevronDown, Search, Download, MoreVertical, UserPlus, Plus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [userToDelete, setUserToDelete] = useState<string | null>(null);

  // Form state
  const [formState, setFormState] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    contactNumber: '',
    role: 'trainer',
    branch: ''
  });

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
        toast('Could not load admins and instructors');
        return;
      }

      setAdminInstructors(data || []);
    } catch (error) {
      console.error('Error:', error);
      toast('An unexpected error occurred');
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

  // Handle form input changes
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormState(prev => ({ ...prev, [name]: value }));
  };

  // Handle select changes
  const handleSelectChange = (name: string, value: string) => {
    setFormState(prev => ({ ...prev, [name]: value }));
  };

  // Handle add user submit
  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      // First, create the auth user
      const { data, error } = await supabase.auth.signUp({
        email: formState.email,
        password: formState.password,
        options: {
          data: {
            first_name: formState.firstName,
            last_name: formState.lastName,
            role: formState.role,
            contact_number: formState.contactNumber,
            branch: formState.branch
          }
        }
      });

      if (error) {
        toast(`Error creating user: ${error.message}`);
        return;
      }

      toast('User created successfully!');
      fetchAdminInstructors();
      setShowAddDialog(false);
      // Reset form
      setFormState({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        contactNumber: '',
        role: 'trainer',
        branch: ''
      });
    } catch (error) {
      console.error('Error creating user:', error);
      toast('Error creating user');
    }
  };

  // Handle delete user
  const handleDeleteUser = (userId: string) => {
    setUserToDelete(userId);
    setShowDeleteDialog(true);
  };

  // Execute delete
  const executeDelete = async () => {
    if (!userToDelete) return;

    try {
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', userToDelete);

      if (error) {
        toast('Failed to delete user');
        console.error('Error deleting user:', error);
        return;
      }

      toast('User deleted successfully');
      fetchAdminInstructors();
    } catch (error) {
      console.error('Unexpected error:', error);
      toast('An unexpected error occurred');
    } finally {
      setShowDeleteDialog(false);
      setUserToDelete(null);
    }
  };

  // Export data as CSV
  const exportToCSV = () => {
    const headers = ['Name', 'Role', 'Email', 'Contact Number', 'Date Added', 'Branch'];
    const data = filteredAdminInstructors.map(person => ([
      `${person.first_name} ${person.last_name}`,
      person.role.toUpperCase(),
      person.email,
      person.contact_number || '',
      new Date(person.created_at).toLocaleDateString(),
      person.branch || ''
    ]));
    
    const csvContent = [
      headers.join(','),
      ...data.map(row => row.join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `admins-instructors_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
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
          
          <button 
            className="flex items-center bg-blue-600 text-white px-4 py-2 rounded-md shadow hover:bg-blue-700 transition ml-2"
            onClick={() => setShowAddDialog(true)}
          >
            <UserPlus className="h-4 w-4 mr-2" /> Add Instructor
          </button>
          
          <button 
            className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 ml-2"
            onClick={exportToCSV}
          >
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
                    <div>{person.contact_number || '-'}</div>
                  </td>
                  <td className="px-4 py-3">
                    {new Date(person.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    {person.branch || '-'}
                  </td>
                  <td className="px-4 py-3">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="p-2 rounded hover:bg-gray-100">
                          <MoreVertical className="h-4 w-4 text-gray-500" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem>Edit</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleDeleteUser(person.id)} className="text-red-600">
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

      {/* Add User Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Add New Admin/Instructor</DialogTitle>
          </DialogHeader>
          
          <form onSubmit={handleAddUser} className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name</Label>
                <Input 
                  id="firstName"
                  name="firstName"
                  value={formState.firstName}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name</Label>
                <Input 
                  id="lastName"
                  name="lastName"
                  value={formState.lastName}
                  onChange={handleInputChange}
                  required
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input 
                id="email"
                name="email"
                type="email"
                value={formState.email}
                onChange={handleInputChange}
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input 
                id="password"
                name="password"
                type="password"
                value={formState.password}
                onChange={handleInputChange}
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="contactNumber">Contact Number</Label>
              <Input 
                id="contactNumber"
                name="contactNumber"
                value={formState.contactNumber}
                onChange={handleInputChange}
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="role">Role</Label>
              <Select 
                value={formState.role} 
                onValueChange={(value) => handleSelectChange('role', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="trainer">Trainer</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="branch">Branch</Label>
              <Input 
                id="branch"
                name="branch"
                value={formState.branch}
                onChange={handleInputChange}
              />
            </div>
            
            <DialogFooter className="pt-4">
              <Button variant="outline" type="button" onClick={() => setShowAddDialog(false)}>Cancel</Button>
              <Button type="submit">Add User</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete User</DialogTitle>
          </DialogHeader>
          <p className="py-4">Are you sure you want to delete this user? This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>Cancel</Button>
            <Button variant="destructive" onClick={executeDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminsInstructors;
