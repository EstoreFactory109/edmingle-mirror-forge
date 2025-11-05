
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AddUserForm } from '@/components/admin/users/AddUserForm';
import { ArrowLeft } from 'lucide-react';

const AddUser = () => {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Check if we came from learners page to default to student role
  const isFromLearners = location.pathname.includes('/learners');

  const handleUserAdded = () => {
    // Navigate back to learners page if we came from there, otherwise to users page
    if (isFromLearners) {
      navigate('/admin/learners');
    } else {
      navigate('/admin/users');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <div className="mb-6">
        <Button
          variant="ghost"
          onClick={() => navigate(-1)}
          className="mb-4"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <h1 className="text-3xl font-bold text-gray-900">Add New User</h1>
        <p className="text-gray-500 mt-1">
          {isFromLearners 
            ? 'Create a new learner account for your platform.' 
            : 'Create a new user account for your platform.'}
        </p>
      </div>

      <AddUserForm onUserAdded={handleUserAdded} lockRoleToStudent={isFromLearners} />
    </div>
  );
};

export default AddUser;

