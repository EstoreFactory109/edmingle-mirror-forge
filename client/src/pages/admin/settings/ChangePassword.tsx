
import { useState, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "@/hooks/use-toast";

const ChangePassword = () => {
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Refs for uncontrolled inputs
  const oldPasswordRef = useRef<HTMLInputElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  // Password verification function
  const handleVerifyPassword = async () => {
    const currentPasswordValue = oldPasswordRef.current?.value || '';
    if (!currentPasswordValue) {
      toast({
        title: "Error",
        description: "Please enter your current password",
        variant: "destructive",
      });
      return;
    }

    setIsVerifying(true);
    try {
      console.log('Verifying password...');

      // Get token from localStorage
      const storedUser = localStorage.getItem('user');
      let token = null;

      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      const response = await fetch('/api/admin/verify-current-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
        body: JSON.stringify({
          currentPassword: currentPasswordValue
        })
      });

      const responseText = await response.text();
      console.log('Password verification response:', responseText);

      if (!responseText) {
        throw new Error('Empty response from server');
      }

      const data = JSON.parse(responseText);

      if (data.status === 200) {
        toast({
          title: "Success",
          description: data.message || "Password verified successfully!",
        });
        setIsVerified(true);
      } else {
        throw new Error(data.message || 'Password verification failed');
      }
    } catch (error) {
      console.error('Password verification error:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : 'Password verification failed',
        variant: "destructive",
      });
    } finally {
      setIsVerifying(false);
    }
  };

  // Password change function
  const handleChangePassword = async () => {
    const newPasswordValue = newPasswordRef.current?.value || '';
    const confirmPasswordValue = confirmPasswordRef.current?.value || '';
    
    if (!newPasswordValue || !confirmPasswordValue) {
      toast({
        title: "Error",
        description: "Please fill in both password fields",
        variant: "destructive",
      });
      return;
    }

    if (newPasswordValue !== confirmPasswordValue) {
      toast({
        title: "Error",
        description: "New passwords do not match",
        variant: "destructive",
      });
      return;
    }

    if (newPasswordValue.length < 8) {
      toast({
        title: "Error",
        description: "Password must be at least 8 characters long",
        variant: "destructive",
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      console.log('Changing password...');

      // Get token from localStorage
      const storedUser = localStorage.getItem('user');
      let token = null;

      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      const response = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
        body: JSON.stringify({
          newPassword: newPasswordValue
        })
      });

      const responseText = await response.text();
      console.log('Password change response:', responseText);

      if (!responseText) {
        throw new Error('Empty response from server');
      }

      const data = JSON.parse(responseText);

      if (data.status === 200) {
        toast({
          title: "Success",
          description: data.message || "Password changed successfully!",
        });

        // Reset form
        if (oldPasswordRef.current) oldPasswordRef.current.value = '';
        if (newPasswordRef.current) newPasswordRef.current.value = '';
        if (confirmPasswordRef.current) confirmPasswordRef.current.value = '';
        setIsVerified(false);
      } else {
        throw new Error(data.message || 'Failed to change password');
      }
    } catch (error) {
      console.error('Password change error:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : 'Failed to change password',
        variant: "destructive",
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <>
      <h1 className="text-2xl font-bold mb-6">Change Password</h1>

      <Card>
        <CardContent className="p-6">
          <div className="space-y-6 max-w-2xl mx-auto">
            <div className="grid gap-2">
              <Label htmlFor="old-password">
                Current Password
              </Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    ref={oldPasswordRef}
                    id="old-password"
                    type={showOldPassword ? "text" : "password"}
                    placeholder="Enter Current Password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                    onClick={() => setShowOldPassword(!showOldPassword)}
                  >
                    {showOldPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                <Button
                  type="button"
                  onClick={handleVerifyPassword}
                  disabled={isVerifying}
                  className="px-4"
                >
                  {isVerifying ? "Verifying..." : "Verify"}
                </Button>
              </div>
              {isVerified && (
                <p className="text-green-600 text-sm mt-2">✓ Password verified successfully</p>
              )}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="new-password">
                New Password
                {isVerified && (
                  <span className="ml-2 text-green-600 text-xs">✓ Ready to change</span>
                )}
              </Label>
              <div className="relative">
                <Input
                  ref={newPasswordRef}
                  id="new-password"
                  type={showNewPassword ? "text" : "password"}
                  placeholder={isVerified ? "Type New Password" : "Verify current password first"}
                  disabled={!isVerified}
                  className={`pr-10 ${!isVerified ? "bg-gray-50" : ""}`}
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                >
                  {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {!isVerified && (
                <p className="text-xs text-gray-500 mt-1">Please verify your current password first</p>
              )}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="confirm-password">
                Confirm New Password
                {isVerified && (
                  <span className="ml-2 text-green-600 text-xs">✓ Ready to change</span>
                )}
              </Label>
              <div className="relative">
                <Input
                  ref={confirmPasswordRef}
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder={isVerified ? "Confirm New Password" : "Verify current password first"}
                  disabled={!isVerified}
                  className={`pr-10 ${!isVerified ? "bg-gray-50" : ""}`}
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {!isVerified && (
                <p className="text-xs text-gray-500 mt-1">Please verify your current password first</p>
              )}
            </div>


            <div className="flex gap-2">
              <Button
                onClick={handleChangePassword}
                disabled={!isVerified || isChangingPassword}
                className="bg-red-500 hover:bg-red-600"
              >
                {isChangingPassword ? 'Changing...' : 'CHANGE PASSWORD'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  );
};

export default ChangePassword;
