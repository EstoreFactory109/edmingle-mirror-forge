import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { 
  Bell, Lock, User, Globe, Mail, 
  Smartphone, Calendar, Video, Shield 
} from 'lucide-react';

const TrainerSettings = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('notifications');
  
  // Notification settings
  const [notifications, setNotifications] = useState({
    emailNewStudent: true,
    emailClassReminder: true,
    emailAttendanceAlert: false,
    smsClassReminder: false,
    smsEmergencyAlert: true,
    pushNotifications: true
  });

  // Privacy settings
  const [privacy, setPrivacy] = useState({
    showProfile: true,
    showEmail: false,
    showPhone: false,
    allowStudentContact: true
  });

  // Password change
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const handleNotificationChange = (key: string) => {
    setNotifications(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handlePrivacyChange = (key: string) => {
    setPrivacy(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPasswordData({
      ...passwordData,
      [e.target.name]: e.target.value
    });
  };

  const saveNotificationSettings = async () => {
    setLoading(true);
    try {
      // TODO: Implement API call to save notification settings
      toast.success('Notification settings updated');
    } catch (error) {
      toast.error('Failed to update notification settings');
    } finally {
      setLoading(false);
    }
  };

  const savePrivacySettings = async () => {
    setLoading(true);
    try {
      // TODO: Implement API call to save privacy settings
      toast.success('Privacy settings updated');
    } catch (error) {
      toast.error('Failed to update privacy settings');
    } finally {
      setLoading(false);
    }
  };

  const updatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }

    if (passwordData.newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      // TODO: Implement password update API call
      toast.success('Password updated successfully');
      setPasswordData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
    } catch (error) {
      toast.error('Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'privacy', label: 'Privacy', icon: Shield },
    { id: 'password', label: 'Change Password', icon: Lock },
    { id: 'preferences', label: 'Preferences', icon: User }
  ];

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-600 mt-2">Manage your account settings and preferences</p>
      </div>

      {/* Tab Navigation */}
      <div className="flex space-x-1 mb-6 border-b">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center px-4 py-2 border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-pregnancy101-primary text-pregnancy101-primary'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <tab.icon className="h-4 w-4 mr-2" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notifications Tab */}
      {activeTab === 'notifications' && (
        <Card>
          <CardHeader>
            <CardTitle>Notification Preferences</CardTitle>
            <CardDescription>
              Choose how you want to be notified about important updates
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <h3 className="font-semibold mb-4 flex items-center">
                <Mail className="h-4 w-4 mr-2" />
                Email Notifications
              </h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="emailNewStudent" className="flex flex-col">
                    <span>New Student Enrollment</span>
                    <span className="text-sm text-gray-500">Get notified when a student joins your batch</span>
                  </Label>
                  <Switch
                    id="emailNewStudent"
                    checked={notifications.emailNewStudent}
                    onCheckedChange={() => handleNotificationChange('emailNewStudent')}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="emailClassReminder" className="flex flex-col">
                    <span>Class Reminders</span>
                    <span className="text-sm text-gray-500">Receive reminders before your classes</span>
                  </Label>
                  <Switch
                    id="emailClassReminder"
                    checked={notifications.emailClassReminder}
                    onCheckedChange={() => handleNotificationChange('emailClassReminder')}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="emailAttendanceAlert" className="flex flex-col">
                    <span>Low Attendance Alerts</span>
                    <span className="text-sm text-gray-500">Get notified about low attendance in your classes</span>
                  </Label>
                  <Switch
                    id="emailAttendanceAlert"
                    checked={notifications.emailAttendanceAlert}
                    onCheckedChange={() => handleNotificationChange('emailAttendanceAlert')}
                  />
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-semibold mb-4 flex items-center">
                <Smartphone className="h-4 w-4 mr-2" />
                SMS Notifications
              </h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="smsClassReminder" className="flex flex-col">
                    <span>Class Reminders</span>
                    <span className="text-sm text-gray-500">Get SMS reminders for your classes</span>
                  </Label>
                  <Switch
                    id="smsClassReminder"
                    checked={notifications.smsClassReminder}
                    onCheckedChange={() => handleNotificationChange('smsClassReminder')}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="smsEmergencyAlert" className="flex flex-col">
                    <span>Emergency Alerts</span>
                    <span className="text-sm text-gray-500">Receive urgent notifications via SMS</span>
                  </Label>
                  <Switch
                    id="smsEmergencyAlert"
                    checked={notifications.smsEmergencyAlert}
                    onCheckedChange={() => handleNotificationChange('smsEmergencyAlert')}
                  />
                </div>
              </div>
            </div>

            <Button onClick={saveNotificationSettings} disabled={loading}>
              {loading ? 'Saving...' : 'Save Notification Settings'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Privacy Tab */}
      {activeTab === 'privacy' && (
        <Card>
          <CardHeader>
            <CardTitle>Privacy Settings</CardTitle>
            <CardDescription>
              Control what information is visible to others
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="showProfile" className="flex flex-col">
                  <span>Public Profile</span>
                  <span className="text-sm text-gray-500">Allow students to view your profile</span>
                </Label>
                <Switch
                  id="showProfile"
                  checked={privacy.showProfile}
                  onCheckedChange={() => handlePrivacyChange('showProfile')}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="showEmail" className="flex flex-col">
                  <span>Show Email Address</span>
                  <span className="text-sm text-gray-500">Display your email on your profile</span>
                </Label>
                <Switch
                  id="showEmail"
                  checked={privacy.showEmail}
                  onCheckedChange={() => handlePrivacyChange('showEmail')}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="showPhone" className="flex flex-col">
                  <span>Show Phone Number</span>
                  <span className="text-sm text-gray-500">Display your phone number on your profile</span>
                </Label>
                <Switch
                  id="showPhone"
                  checked={privacy.showPhone}
                  onCheckedChange={() => handlePrivacyChange('showPhone')}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="allowStudentContact" className="flex flex-col">
                  <span>Allow Student Messages</span>
                  <span className="text-sm text-gray-500">Let students contact you directly</span>
                </Label>
                <Switch
                  id="allowStudentContact"
                  checked={privacy.allowStudentContact}
                  onCheckedChange={() => handlePrivacyChange('allowStudentContact')}
                />
              </div>
            </div>

            <Button onClick={savePrivacySettings} disabled={loading}>
              {loading ? 'Saving...' : 'Save Privacy Settings'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Password Tab */}
      {activeTab === 'password' && (
        <Card>
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
            <CardDescription>
              Update your account password
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={updatePassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="currentPassword">Current Password</Label>
                <Input
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  value={passwordData.currentPassword}
                  onChange={handlePasswordChange}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newPassword">New Password</Label>
                <Input
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  value={passwordData.newPassword}
                  onChange={handlePasswordChange}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm New Password</Label>
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  value={passwordData.confirmPassword}
                  onChange={handlePasswordChange}
                  required
                />
              </div>
              <Button type="submit" disabled={loading}>
                {loading ? 'Updating...' : 'Update Password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Preferences Tab */}
      {activeTab === 'preferences' && (
        <Card>
          <CardHeader>
            <CardTitle>Teaching Preferences</CardTitle>
            <CardDescription>
              Set your teaching preferences and availability
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="timezone">Timezone</Label>
                <select
                  id="timezone"
                  className="w-full mt-2 px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-pregnancy101-primary"
                >
                  <option value="UTC">UTC</option>
                  <option value="EST">Eastern Time</option>
                  <option value="PST">Pacific Time</option>
                  <option value="IST">India Standard Time</option>
                </select>
              </div>

              <div>
                <Label htmlFor="language">Preferred Language</Label>
                <select
                  id="language"
                  className="w-full mt-2 px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-pregnancy101-primary"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="es">Spanish</option>
                </select>
              </div>

              <div>
                <Label htmlFor="availability">Weekly Availability</Label>
                <p className="text-sm text-gray-500 mt-1 mb-3">
                  Set your general availability for teaching
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="minHours">Minimum Hours/Week</Label>
                    <Input
                      id="minHours"
                      type="number"
                      placeholder="10"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="maxHours">Maximum Hours/Week</Label>
                    <Input
                      id="maxHours"
                      type="number"
                      placeholder="30"
                      className="mt-1"
                    />
                  </div>
                </div>
              </div>
            </div>

            <Button onClick={() => toast.info('Preferences feature coming soon')} disabled={loading}>
              Save Preferences
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default TrainerSettings;
