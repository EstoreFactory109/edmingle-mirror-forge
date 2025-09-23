
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";

interface SmsTemplate {
  id: string;
  action: string;
  scheduleTime?: string;
  description?: string; // Added description as an optional property
  toStudent: boolean;
  toParent: boolean;
  toTeacher: boolean;
  toAdmin: boolean;
}

const SmsNotification = () => {
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [templates, setTemplates] = useState<SmsTemplate[]>([
    {
      id: "absent",
      action: "Student marked as Absent",
      toStudent: true,
      toParent: true,
      toTeacher: false,
      toAdmin: false,
    },
    {
      id: "present",
      action: "Student marked as Present",
      toStudent: true,
      toParent: true,
      toTeacher: false,
      toAdmin: false,
    },
    {
      id: "exam-result",
      action: "Exam result announced",
      toStudent: true,
      toParent: true,
      toTeacher: false,
      toAdmin: false,
    },
    {
      id: "new-exam",
      action: "New Exam scheduled",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
    {
      id: "exam-cancelled",
      action: "Exam cancelled",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
    {
      id: "exam-rescheduled",
      action: "Exam rescheduled",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
    {
      id: "exam-reminder",
      action: "Exam reminder",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
    {
      id: "fee-reminder",
      action: "Fee reminder",
      toStudent: true,
      toParent: true,
      toTeacher: false,
      toAdmin: false,
    },
    {
      id: "extra-class",
      action: "Extra class scheduled",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
    {
      id: "class-cancelled",
      action: "Class cancelled",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
    {
      id: "class-rescheduled",
      action: "Class rescheduled",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
    {
      id: "class-cancelled-rescheduled",
      action: "Class cancelled and rescheduled",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
    {
      id: "class-reminder",
      action: "Class reminder",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
    {
      id: "class-started",
      action: "Live class started reminder",
      description: "This reminder will be sent to the student when the class is started by admin/tutors.",
      toStudent: true,
      toParent: true,
      toTeacher: true,
      toAdmin: true,
    },
  ]);

  const toggleRecipient = (id: string, field: keyof SmsTemplate) => {
    if (field === 'id' || field === 'action' || field === 'scheduleTime' || field === 'description') return;
    
    setTemplates((prev) =>
      prev.map((template) =>
        template.id === id
          ? { ...template, [field]: !template[field] }
          : template
      )
    );
  };

  const handleEditTemplate = (id: string, recipient: string) => {
    toast({
      title: "Edit Template",
      description: `Opening template editor for ${id} - ${recipient}`,
    });
  };

  const handleSaveChanges = () => {
    toast({
      title: "Success",
      description: "SMS settings have been saved successfully.",
    });
  };

  return (
    <>
      <h1 className="text-2xl font-bold mb-6">SMS Settings</h1>

      <Tabs defaultValue="sms-settings" className="w-full">
        <TabsList className="border-b mb-6">
          <TabsTrigger value="sms-settings" className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none">
            SMS Settings
          </TabsTrigger>
          <TabsTrigger value="sms-mask" className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none">
            SMS Mask
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sms-settings" className="space-y-4">
          <div className="flex justify-end mb-4">
            <div className="flex items-center gap-2">
              <label htmlFor="enable-sms" className="text-sm font-medium">
                Enable SMS
              </label>
              <Checkbox 
                id="enable-sms" 
                checked={smsEnabled}
                onCheckedChange={(checked) => setSmsEnabled(!!checked)}
              />
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Action</TableHead>
                  <TableHead className="w-[150px]">Schedule Time</TableHead>
                  <TableHead className="w-[120px] text-center">To Student</TableHead>
                  <TableHead className="w-[120px] text-center">To Parent</TableHead>
                  <TableHead className="w-[120px] text-center">To Teacher</TableHead>
                  <TableHead className="w-[120px] text-center">To Admin</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((template) => (
                  <TableRow key={template.id}>
                    <TableCell>{template.action}</TableCell>
                    <TableCell>{template.scheduleTime || ""}</TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center">
                        <Checkbox 
                          checked={template.toStudent} 
                          onCheckedChange={() => toggleRecipient(template.id, 'toStudent')}
                        />
                        {template.toStudent && (
                          <Button 
                            variant="link" 
                            className="text-blue-600 text-xs" 
                            onClick={() => handleEditTemplate(template.id, 'Student')}
                          >
                            Edit Template
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center">
                        <Checkbox 
                          checked={template.toParent} 
                          onCheckedChange={() => toggleRecipient(template.id, 'toParent')}
                        />
                        {template.toParent && (
                          <Button 
                            variant="link" 
                            className="text-blue-600 text-xs" 
                            onClick={() => handleEditTemplate(template.id, 'Parent')}
                          >
                            Edit Template
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center">
                        <Checkbox 
                          checked={template.toTeacher} 
                          onCheckedChange={() => toggleRecipient(template.id, 'toTeacher')}
                        />
                        {template.toTeacher && (
                          <Button 
                            variant="link" 
                            className="text-blue-600 text-xs" 
                            onClick={() => handleEditTemplate(template.id, 'Teacher')}
                          >
                            Edit Template
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center">
                        <Checkbox 
                          checked={template.toAdmin} 
                          onCheckedChange={() => toggleRecipient(template.id, 'toAdmin')}
                        />
                        {template.toAdmin && (
                          <Button 
                            variant="link" 
                            className="text-blue-600 text-xs" 
                            onClick={() => handleEditTemplate(template.id, 'Admin')}
                          >
                            Edit Template
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-end mt-6">
            <Button onClick={handleSaveChanges}>Save</Button>
          </div>
        </TabsContent>

        <TabsContent value="sms-mask">
          <div className="text-center py-10">
            <p className="text-muted-foreground">SMS mask settings will be displayed here.</p>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
};

export default SmsNotification;
