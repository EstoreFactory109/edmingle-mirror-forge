
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { UsersList } from '@/components/admin/users/UsersList';
import { AddUserForm } from '@/components/admin/users/AddUserForm';

const Users = () => {
  const [isAddingUser, setIsAddingUser] = useState(false);
  const { userRole } = useAuth();

  const handleUserAdded = () => {
    setIsAddingUser(false);
  };

  if (userRole !== 'admin') {
    return (
      <div className="flex items-center justify-center h-full">
        <h1 className="text-2xl font-bold text-red-500">
          You don't have permission to access this page
        </h1>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">User Management</h1>
        <Button onClick={() => setIsAddingUser(!isAddingUser)}>
          {isAddingUser ? 'Cancel' : 'Add User'}
        </Button>
      </div>

      {isAddingUser && (
        <AddUserForm onUserAdded={handleUserAdded} />
      )}

      <UsersList />
    </div>
  );
};

export default Users;
