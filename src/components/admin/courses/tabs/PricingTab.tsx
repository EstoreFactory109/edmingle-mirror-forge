
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface PricingPlan {
  id: string;
  name: string;
  type: string;
  price: number;
  expiry: string | null;
}

interface PricingTabProps {
  courseId: string;
  pricingPlans: PricingPlan[];
  isPublished: boolean;
  onUpdateSuccess: () => void;
}

export const PricingTab = ({ courseId, pricingPlans, isPublished, onUpdateSuccess }: PricingTabProps) => {
  const [publishSettings, setPublishSettings] = useState({
    web: true,
    android: false,
    ios: false,
    enableFreePreview: false,
    onDemandCourse: false,
    featured: false
  });

  const handlePublishSettingChange = (name: string, checked: boolean) => {
    setPublishSettings(prev => ({ ...prev, [name]: checked }));
  };

  const handlePublishCourse = async () => {
    if (!courseId) return;
    
    try {
      const { error } = await supabase
        .from('courses')
        .update({
          is_published: true,
          updated_at: new Date().toISOString()
        })
        .eq('id', courseId);

      if (error) {
        toast.error("Error publishing course");
        console.error(error);
        return;
      }

      toast.success("Course published successfully");
      onUpdateSuccess();
    } catch (error) {
      console.error("Error publishing course:", error);
      toast.error("Error publishing course");
    }
  };

  const handleUnpublishCourse = async () => {
    if (!courseId) return;
    
    try {
      const { error } = await supabase
        .from('courses')
        .update({
          is_published: false,
          updated_at: new Date().toISOString()
        })
        .eq('id', courseId);

      if (error) {
        toast.error("Error unpublishing course");
        console.error(error);
        return;
      }

      toast.success("Course unpublished successfully");
      onUpdateSuccess();
    } catch (error) {
      console.error("Error unpublishing course:", error);
      toast.error("Error unpublishing course");
    }
  };

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="space-y-6">
          <div>
            <h3 className="text-base font-medium mb-2">Publish to platforms</h3>
            <p className="text-sm text-gray-500 mb-4">The course will only be visible on the platforms selected</p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className={`border ${publishSettings.web ? 'border-blue-500' : 'border-gray-200'} rounded-md p-4`}>
                <div className="flex justify-between items-start">
                  <div>
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-blue-500">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="2" y1="12" x2="22" y2="12"></line>
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                    </svg>
                    <h4 className="font-medium mt-2">Web</h4>
                    <p className="text-sm text-gray-500 mt-1">Publish this course on your web domain for browser access.</p>
                  </div>
                  <Checkbox 
                    checked={publishSettings.web}
                    onCheckedChange={(checked) => handlePublishSettingChange('web', checked as boolean)}
                  />
                </div>
              </div>

              <div className={`border ${publishSettings.android ? 'border-blue-500' : 'border-gray-200'} rounded-md p-4`}>
                <div className="flex justify-between items-start">
                  <div>
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-green-500">
                      <path d="M5 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1"></path>
                      <polygon points="12 15 17 21 7 21 12 15"></polygon>
                    </svg>
                    <h4 className="font-medium mt-2">Android app</h4>
                    <p className="text-sm text-gray-500 mt-1">Make this course available on your Android app for wider reach.</p>
                  </div>
                  <Checkbox 
                    checked={publishSettings.android}
                    onCheckedChange={(checked) => handlePublishSettingChange('android', checked as boolean)}
                  />
                </div>
              </div>

              <div className={`border ${publishSettings.ios ? 'border-blue-500' : 'border-gray-200'} rounded-md p-4`}>
                <div className="flex justify-between items-start">
                  <div>
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-500">
                      <path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 18 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-4 4.78C4 12 7 20 10 20c1.25 0 2.5-1.06 4-1.06Z"></path>
                      <path d="M10 2c1 .5 2 2 2 5"></path>
                    </svg>
                    <h4 className="font-medium mt-2">iOS app</h4>
                    <p className="text-sm text-gray-500 mt-1">Feature this course on your iOS app for Apple iPhone and iPad users.</p>
                  </div>
                  <Checkbox 
                    checked={publishSettings.ios}
                    onCheckedChange={(checked) => handlePublishSettingChange('ios', checked as boolean)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Additional settings */}
          <div className="space-y-3 pt-4">
            <div className="flex items-start space-x-3">
              <Checkbox 
                id="enableFreePreview" 
                checked={publishSettings.enableFreePreview}
                onCheckedChange={(checked) => handlePublishSettingChange('enableFreePreview', checked as boolean)}
              />
              <div>
                <Label htmlFor="enableFreePreview" className="font-medium">Enable free preview</Label>
                <p className="text-sm text-gray-500">Users can enrol in free preview of this course and can access course content marked as "Free Preview"</p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <Checkbox 
                id="onDemandCourse" 
                checked={publishSettings.onDemandCourse}
                onCheckedChange={(checked) => handlePublishSettingChange('onDemandCourse', checked as boolean)}
              />
              <div>
                <Label htmlFor="onDemandCourse" className="font-medium">On-Demand Course</Label>
                <p className="text-sm text-gray-500">New enrollments for this course will be disabled from website and mobile apps. Enrollments can be only done from admin panel.</p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <Checkbox 
                id="featured" 
                checked={publishSettings.featured}
                onCheckedChange={(checked) => handlePublishSettingChange('featured', checked as boolean)}
              />
              <div>
                <Label htmlFor="featured" className="font-medium">Mark as Featured</Label>
                <p className="text-sm text-gray-500">This course will be shown as a featured course on the learner's portal.</p>
              </div>
            </div>
          </div>

          {/* Pricing Plans */}
          <div className="pt-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-medium">Pricing Plans for this branch <span className="ml-2 bg-gray-200 px-2 py-1 rounded text-xs font-normal">{pricingPlans.length}</span></h3>
              <Button variant="outline">+ Create / Edit Plan</Button>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Sr.</TableHead>
                  <TableHead>Pricing plan Name</TableHead>
                  <TableHead>Plan type</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Expiry</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pricingPlans.length > 0 ? (
                  pricingPlans.map((plan, index) => (
                    <TableRow key={plan.id}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell>{plan.name}</TableCell>
                      <TableCell>{plan.type}</TableCell>
                      <TableCell>₹{plan.price}</TableCell>
                      <TableCell>{plan.expiry || "Never"}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8">
                      No pricing plans found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="pt-6 flex justify-end gap-4">
            <Button variant="outline" onClick={handleUnpublishCourse}>Unpublish</Button>
            <Button onClick={handlePublishCourse}>Update</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
