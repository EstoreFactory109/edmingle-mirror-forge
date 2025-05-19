
import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';

interface AddUserFormProps {
  onUserAdded: () => void;
}

export const AddUserForm = ({ onUserAdded }: AddUserFormProps) => {
  const [newUser, setNewUser] = useState({
    email: '',
    password: '',
    first_name: '',
    last_name: '',
    role: 'student' as 'student' | 'trainer' | 'admin'
  });

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // First, create the auth user
      const { data, error } = await supabase.auth.signUp({
        email: newUser.email,
        password: newUser.password,
        options: {
          data: {
            first_name: newUser.first_name,
            last_name: newUser.last_name,
            role: newUser.role
          }
        }
      });

      if (error) {
        toast.error(`Error creating user: ${error.message}`);
        return;
      }

      toast.success('User created successfully!');
      onUserAdded();
      setNewUser({
        email: '',
        password: '',
        first_name: '',
        last_name: '',
        role: 'student'
      });
    } catch (error) {
      console.error('Error creating user:', error);
      toast.error('Error creating user');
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
        <Button type="submit" className="bg-pregnancy101-primary">
          Create User
        </Button>
      </form>
    </Card>
  );
};
