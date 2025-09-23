
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface DripTabProps {
  initialReleaseType?: string;
}

export const DripTab = ({ initialReleaseType = "enrollment" }: DripTabProps) => {
  const [dripSettings, setDripSettings] = useState({
    releaseType: initialReleaseType,
  });

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-medium mb-4">Drip Type</h3>
            
            <div className="flex flex-col p-4 border border-gray-100 bg-gray-50 rounded-md">
              <h3 className="text-lg font-medium mb-4">When will the course content be released?</h3>
              
              <div className="space-y-4">
                <div className="flex items-center space-x-2">
                  <input 
                    type="radio" 
                    id="enrollment-date" 
                    name="release-type" 
                    className="h-4 w-4" 
                    checked={dripSettings.releaseType === 'enrollment'}
                    onChange={() => setDripSettings({...dripSettings, releaseType: 'enrollment'})}
                  />
                  <label htmlFor="enrollment-date">Learner Enrollment Date</label>
                </div>
                
                <div className="flex items-center space-x-2">
                  <input 
                    type="radio" 
                    id="batch-start" 
                    name="release-type" 
                    className="h-4 w-4"
                    checked={dripSettings.releaseType === 'batch_start'}
                    onChange={() => setDripSettings({...dripSettings, releaseType: 'batch_start'})}
                  />
                  <label htmlFor="batch-start">Batch start date</label>
                </div>
                
                <div className="flex items-center space-x-2">
                  <input 
                    type="radio" 
                    id="specific-date" 
                    name="release-type" 
                    className="h-4 w-4"
                    checked={dripSettings.releaseType === 'specific_date'}
                    onChange={() => setDripSettings({...dripSettings, releaseType: 'specific_date'})}
                  />
                  <label htmlFor="specific-date">Specific Date</label>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <Button>Save Changes</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
