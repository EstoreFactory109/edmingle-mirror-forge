
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { markDataAsStale } from '@/store/slices/usersSlice';

interface AddUserFormProps {
  onUserAdded: () => void;
  lockRoleToStudent?: boolean;
}

export const AddUserForm = ({ onUserAdded, lockRoleToStudent = false }: AddUserFormProps) => {
  const dispatch = useAppDispatch();
  const user = useAppSelector(state => state.user.user);
  const [isLoading, setIsLoading] = useState(false);
  
  const [newUser, setNewUser] = useState({
    email: '',
    password: '',
    first_name: '',
    last_name: '',
    phone: '',
    role: 'student' as 'student' | 'trainer' | 'admin'
  });

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      // Determine the API endpoint based on role
      let endpoint = '';
      switch (newUser.role) {
        case 'admin':
          endpoint = API_ENDPOINTS.admin.create;
          break;
        case 'trainer':
          endpoint = API_ENDPOINTS.trainer.create;
          break;
        case 'student':
          endpoint = API_ENDPOINTS.student.signup;
          break;
        default:
          toast.error('Invalid role selected');
          setIsLoading(false);
          return;
      }

      // Prepare request body
      const requestBody: any = {
        first_name: newUser.first_name,
        last_name: newUser.last_name,
        email: newUser.email,
        phone: newUser.phone,
        role: newUser.role,
        password: newUser.password
      };

      // Add pregnancy_stage for student role (required by backend)
      if (newUser.role === 'student') {
        requestBody.pregnancy_stage = 'none'; // Default value for admin-created students
      }

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify(requestBody)
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.message || 'Error creating user');
        return;
      }

      toast.success('User created successfully!');
      
      // Mark users data as stale to trigger refresh
      dispatch(markDataAsStale());
      
      onUserAdded();
      setNewUser({
        email: '',
        password: '',
        first_name: '',
        last_name: '',
        phone: '',
        role: 'student'
      });
    } catch (error) {
      console.error('Error creating user:', error);
      toast.error('Error creating user');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="p-4">
      <h2 className="text-lg font-semibold mb-4">Add New User</h2>
      <form onSubmit={handleAddUser} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <label htmlFor="firstName" className="text-sm font-medium">First Name</label>
            <Input
              id="firstName"
              value={newUser.first_name}
              onChange={e => setNewUser({ ...newUser, first_name: e.target.value })}
              required
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="lastName" className="text-sm font-medium">Last Name</label>
            <Input
              id="lastName"
              value={newUser.last_name}
              onChange={e => setNewUser({ ...newUser, last_name: e.target.value })}
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <label htmlFor="email" className="text-sm font-medium">Email</label>
          <Input
            id="email"
            type="email"
            value={newUser.email}
            onChange={e => setNewUser({ ...newUser, email: e.target.value })}
            required
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="phone" className="text-sm font-medium">Phone</label>
          <Input
            id="phone"
            type="tel"
            value={newUser.phone}
            onChange={e => setNewUser({ ...newUser, phone: e.target.value })}
            required
            placeholder="+1234567890"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="password" className="text-sm font-medium">Password</label>
          <Input
            id="password"
            type="password"
            value={newUser.password}
            onChange={e => setNewUser({ ...newUser, password: e.target.value })}
            required
            minLength={6}
          />
        </div>
        {!lockRoleToStudent && (
          <div className="space-y-2">
            <label htmlFor="role" className="text-sm font-medium">Role</label>
            <select
              id="role"
              value={newUser.role}
              onChange={e => setNewUser({ ...newUser, role: e.target.value as 'student' | 'trainer' | 'admin' })}
              className="w-full p-2 border border-gray-300 rounded"
              required
            >
              <option value="student">Student</option>
              <option value="trainer">Trainer</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        )}
        <Button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white" disabled={isLoading}>
          {isLoading ? 'Creating...' : 'Create User'}
        </Button>
      </form>
    </Card>
  );
};
