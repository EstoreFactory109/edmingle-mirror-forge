
import React from 'react';
import { useAuth } from '@/contexts/AuthContext';

const Profile = () => {
  const { user } = useAuth();
  const userData = user?.user_metadata || {};
  
  // Profile data
  const profileData = [
    { label: 'Registration Date', value: 'April 22, 2025 9:12 am' },
    { label: 'First Name', value: userData.first_name || 'Parth' },
    { label: 'Last Name', value: userData.last_name || 'Trivedi' },
    { label: 'Username', value: userData.username || 'parth' },
    { label: 'Email', value: user?.email || 'parthtrivedi93@gmail.com' },
    { label: 'Phone Number', value: userData.phone || '-' },
    { label: 'Skill/Occupation', value: userData.occupation || '-' },
    { label: 'Biography', value: userData.biography || '-' },
  ];

  return (
    <div className="container p-6 max-w-6xl">
      <h1 className="text-2xl font-bold mb-6">My Profile</h1>

      <div className="bg-white rounded-md shadow">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
          {profileData.map((item, index) => (
            <div key={index} className="flex flex-col">
              <div className="flex justify-between mb-2">
                <span className="text-gray-500">{item.label}</span>
              </div>
              <div className="font-semibold">{item.value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Profile;
