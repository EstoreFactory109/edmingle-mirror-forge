import { useState } from 'react';
import AdminLayout from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/contexts/AuthContext";

const YourProfile = () => {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);

  const personalInfo = {
    name: user?.user_metadata?.first_name + ' ' + user?.user_metadata?.last_name || 'N/A',
    username: user?.email?.split('@')[0] || 'N/A',
    dateOfBirth: 'N/A',
    religion: 'N/A',
    gender: 'N/A',
  };

  const contactInfo = {
    contactNumber: '9157524070',
    altContactNumber: 'N/A',
    email: user?.email || 'N/A',
    address: 'N/A',
    residentialAddress: 'N/A',
    city: 'Ahmedabad',
    state: 'N/A',
    pincode: 'N/A',
  };

  const educationalInfo = {
    standard: 'N/A',
    occupation: 'N/A',
  };

  const otherDetails = {
    timezone: '(UTC+05:30) Asia/Calcutta',
    about: 'N/A',
  };

  return (
    <AdminLayout>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Your Profile</h1>
        <Button onClick={() => setIsEditing(!isEditing)}>
          {isEditing ? 'Save' : 'Edit'}
        </Button>
      </div>

      <Card>
        <CardContent className="p-6">
          <div className="grid md:grid-cols-6 gap-8">
            {/* Left column with avatar */}
            <div className="md:col-span-1 flex flex-col items-center">
              <Avatar className="h-32 w-32 mb-4">
                <AvatarFallback className="text-4xl">{user?.user_metadata?.first_name?.[0] || 'U'}</AvatarFallback>
              </Avatar>
              <Button variant="outline">Change Picture</Button>
            </div>

            {/* Right column with profile info */}
            <div className="md:col-span-5">
              {/* Personal Information */}
              <div className="mb-8">
                <h2 className="text-xl font-semibold text-gray-800 mb-4">Personal Information</h2>
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Name *</p>
                      <p className="text-base">{personalInfo.name}</p>
                    </div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Date of Birth</p>
                      <p className="text-base">{personalInfo.dateOfBirth}</p>
                    </div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Religion</p>
                      <p className="text-base">{personalInfo.religion}</p>
                    </div>
                  </div>
                  <div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Username *</p>
                      <p className="text-base">{personalInfo.username}</p>
                    </div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Gender</p>
                      <p className="text-base">{personalInfo.gender}</p>
                    </div>
                  </div>
                </div>
              </div>

              <Separator className="my-6" />

              {/* Contact Information */}
              <div className="mb-8">
                <h2 className="text-xl font-semibold text-gray-800 mb-4">Contact Information</h2>
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Contact Number</p>
                      <p className="text-base">{contactInfo.contactNumber}</p>
                    </div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Email</p>
                      <p className="text-base">{contactInfo.email}</p>
                    </div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Address</p>
                      <p className="text-base">{contactInfo.address}</p>
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <p className="text-sm font-medium text-gray-500">City</p>
                        <p className="text-base">{contactInfo.city}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-500">State</p>
                        <p className="text-base">{contactInfo.state}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-500">Pincode</p>
                        <p className="text-base">{contactInfo.pincode}</p>
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Alt. Contact Number</p>
                      <p className="text-base">{contactInfo.altContactNumber}</p>
                    </div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Residential Address</p>
                      <p className="text-base">{contactInfo.residentialAddress}</p>
                    </div>
                  </div>
                </div>
              </div>

              <Separator className="my-6" />

              {/* Educational Information */}
              <div className="mb-8">
                <h2 className="text-xl font-semibold text-gray-800 mb-4">Educational Information</h2>
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Standard</p>
                    <p className="text-base">{educationalInfo.standard}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Occupation</p>
                    <p className="text-base">{educationalInfo.occupation}</p>
                  </div>
                </div>
              </div>

              <Separator className="my-6" />

              {/* Other Details */}
              <div>
                <h2 className="text-xl font-semibold text-gray-800 mb-4">Other Details</h2>
                <div className="mb-4">
                  <p className="text-sm font-medium text-gray-500">Timezone</p>
                  <p className="text-base">{otherDetails.timezone}</p>
                </div>
                <div className="mb-4">
                  <p className="text-sm font-medium text-gray-500">About</p>
                  <p className="text-base">{otherDetails.about}</p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end mt-6">
        <Button onClick={() => setIsEditing(!isEditing)}>
          {isEditing ? 'Save' : 'Edit'}
        </Button>
      </div>
    </AdminLayout>
  );
};

export default YourProfile;
