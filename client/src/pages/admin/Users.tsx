
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { UsersList } from '@/components/admin/users/UsersList';
import { AddUserForm } from '@/components/admin/users/AddUserForm';
import { EditUserDialog } from '@/components/admin/users/EditUserDialog';
import { User } from '@/types/user';
import { ExtendedUser } from '@/store/slices/usersSlice';

const Users = () => {
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [isEditingUser, setIsEditingUser] = useState(false);
  const [editUser, setEditUser] = useState<ExtendedUser | null>(null);
  const { userRole } = useAuth();

  const handleEditClick = (user: ExtendedUser) => {
    setEditUser(user);
    setIsEditingUser(true);
  };

  const handleUserAdded = () => {
    setIsAddingUser(false);
  };

  const handleUserUpdated = () => {
    setIsEditingUser(false);
    setEditUser(null);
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

      <UsersList onEditUser={handleEditClick} />

      <EditUserDialog 
        user={editUser}
        isOpen={isEditingUser}
        onClose={() => setIsEditingUser(false)}
        onUserUpdated={handleUserUpdated}
      />
    </div>
  );
};

export default Users;
