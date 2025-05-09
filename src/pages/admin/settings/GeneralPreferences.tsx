
import { useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { toast } from "@/hooks/use-toast";

const GeneralPreferences = () => {
  const [preferences, setPreferences] = useState({
    allowInstructorsViewRecordings: false,
    enableLearnersUpdateProfile: true,
    enableLearnersUpdateMandatoryFields: true,
    enableLearnersUploadProfileImage: false,
    showProfileCompletionStatus: false,
    restrictAccessToEmptyProfile: false,
    enforcePasswordResetNewUsers: false,
    disableYouTubeControls: true,
    enableTextMaskingMaterials: false,
    enableTextMaskingAssessments: true
  });

  const handleCheckboxChange = (key: string) => {
    setPreferences((prev) => ({
      ...prev,
      [key]: !prev[key as keyof typeof prev],
    }));
  };

  const handleSavePreferences = () => {
    toast({
      title: "Preferences Saved",
      description: "Your general preferences have been updated successfully."
    });
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">General Preferences</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Configure your website's design, colour theme, and settings for a personalised user experience
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline">Cancel</Button>
            <Button onClick={handleSavePreferences}>Save Preferences</Button>
          </div>
        </div>

        <Accordion type="single" collapsible defaultValue="learner-profile" className="w-full">
          <AccordionItem value="learner-profile">
            <AccordionTrigger className="bg-gray-50 px-4 py-3 rounded-md">
              <span className="text-base font-medium">Learner's Profile Settings</span>
            </AccordionTrigger>
            <AccordionContent className="bg-white border border-gray-100 rounded-md mt-2 p-4 space-y-4">
              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="allow-instructors" 
                  checked={preferences.allowInstructorsViewRecordings}
                  onCheckedChange={() => handleCheckboxChange('allowInstructorsViewRecordings')}
                />
                <div className="space-y-1">
                  <label htmlFor="allow-instructors" className="font-medium text-base cursor-pointer">
                    Allow Instructors to view and download zoom class recordings
                  </label>
                  <p className="text-sm text-muted-foreground">
                    This allows instructors to view and download the recorded zoom classes. If unchecked, only the admin can download the recordings.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="enable-profile-update" 
                  checked={preferences.enableLearnersUpdateProfile}
                  onCheckedChange={() => handleCheckboxChange('enableLearnersUpdateProfile')}
                />
                <div className="space-y-1">
                  <label htmlFor="enable-profile-update" className="font-medium text-base cursor-pointer">
                    Enable learners to update their profile
                  </label>
                  <p className="text-sm text-muted-foreground">
                    When enabled, learners will be able to update their name and the Student Sign Up Primary Field (mobile or email), which has been selected by the Admin under Website &amp; App Setup {'>'}  General Settings.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="enable-mandatory-update" 
                  checked={preferences.enableLearnersUpdateMandatoryFields}
                  onCheckedChange={() => handleCheckboxChange('enableLearnersUpdateMandatoryFields')}
                />
                <div className="space-y-1">
                  <label htmlFor="enable-mandatory-update" className="font-medium text-base cursor-pointer">
                    Enable learners to update the mandatory fields on their profile
                  </label>
                  <p className="text-sm text-muted-foreground">
                    This enables learners to add the data to primary fields such as Name and Student Sign-up (Primary field includes an email, which when disabled, learners will not be able to update it). Setup in: Onboard Settings.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="enable-profile-image" 
                  checked={preferences.enableLearnersUploadProfileImage}
                  onCheckedChange={() => handleCheckboxChange('enableLearnersUploadProfileImage')}
                />
                <div className="space-y-1">
                  <label htmlFor="enable-profile-image" className="font-medium text-base cursor-pointer">
                    Enable learners to upload their profile image
                  </label>
                  <p className="text-sm text-muted-foreground">
                    Keep this on if you want your learners to add their profile image on your website and application.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="show-profile-completion" 
                  checked={preferences.showProfileCompletionStatus}
                  onCheckedChange={() => handleCheckboxChange('showProfileCompletionStatus')}
                />
                <div className="space-y-1">
                  <label htmlFor="show-profile-completion" className="font-medium text-base cursor-pointer">
                    Show profile completion status on dashboard
                  </label>
                  <p className="text-sm text-muted-foreground">
                    If Enabled, your learners will see a profile completion status card with 'please complete your profile' message on their dashboard. Profile completion status card will disappear once student fills all the mandatory profile fields.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="restrict-access" 
                  checked={preferences.restrictAccessToEmptyProfile}
                  onCheckedChange={() => handleCheckboxChange('restrictAccessToEmptyProfile')}
                />
                <div className="space-y-1">
                  <label htmlFor="restrict-access" className="font-medium text-base cursor-pointer">
                    Restrict learners' access if any mandatory profile field is empty
                  </label>
                  <p className="text-sm text-muted-foreground">
                    If Enabled, your learners will have to fill all the mandatory profile fields before they can access their dashboard.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="enforce-password-reset" 
                  checked={preferences.enforcePasswordResetNewUsers}
                  onCheckedChange={() => handleCheckboxChange('enforcePasswordResetNewUsers')}
                />
                <div className="space-y-1">
                  <label htmlFor="enforce-password-reset" className="font-medium text-base cursor-pointer">
                    Enforce new users to reset password
                  </label>
                  <p className="text-sm text-muted-foreground">
                    Enable this to prompt new users to reset their passwords forcefully when they login for the first time.
                  </p>
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="course-content" className="mt-4">
            <AccordionTrigger className="bg-gray-50 px-4 py-3 rounded-md">
              <span className="text-base font-medium">Course Content Settings</span>
            </AccordionTrigger>
            <AccordionContent className="bg-white border border-gray-100 rounded-md mt-2 p-4 space-y-4">
              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="disable-youtube-controls" 
                  checked={preferences.disableYouTubeControls}
                  onCheckedChange={() => handleCheckboxChange('disableYouTubeControls')}
                />
                <div className="space-y-1">
                  <label htmlFor="disable-youtube-controls" className="font-medium text-base cursor-pointer">
                    Disable default YouTube Player Controls
                  </label>
                  <p className="text-sm text-muted-foreground">
                    If this setting is enabled, learners will see a custom player control for youtube videos that you upload in course curriculum. This will increase security of your youtube videos as it makes it harder for learners to extract youtube link or share the videos.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="enable-text-masking-materials" 
                  checked={preferences.enableTextMaskingMaterials}
                  onCheckedChange={() => handleCheckboxChange('enableTextMaskingMaterials')}
                />
                <div className="space-y-1">
                  <label htmlFor="enable-text-masking-materials" className="font-medium text-base cursor-pointer">
                    Enable Text/HTML masking for teaching materials
                  </label>
                  <p className="text-sm text-muted-foreground">
                    If this setting is enabled, learners will not be able to select text and perform copy-paste actions for selected types of teaching materials.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Checkbox 
                  id="enable-text-masking-assessments" 
                  checked={preferences.enableTextMaskingAssessments}
                  onCheckedChange={() => handleCheckboxChange('enableTextMaskingAssessments')}
                />
                <div className="space-y-1">
                  <label htmlFor="enable-text-masking-assessments" className="font-medium text-base cursor-pointer">
                    Enable Text/HTML masking for assessments
                  </label>
                  <p className="text-sm text-muted-foreground">
                    If this setting is enabled, learners will not be able to select text and perform copy-paste actions for any kind of assessments across the platform.
                  </p>
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </AdminLayout>
  );
};

export default GeneralPreferences;
