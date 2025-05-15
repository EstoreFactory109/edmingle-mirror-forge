
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/hooks/use-toast";

interface EmailTemplate {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}

const EmailNotification = () => {
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>([
    {
      id: "signup-email",
      name: "SignUp Email Student",
      description: "This email will we send be to Student, when he signs up.",
      enabled: true,
    },
    {
      id: "payment-receipt",
      name: "Payment Receipt Attachment",
      description: "The payment receipt will be sent to the student when he pays for the course.",
      enabled: false,
    },
    {
      id: "payment-reminder",
      name: "Payment Reminder",
      description: "This email will we send be to Student, there is any due remaining for payment.",
      enabled: false,
    },
    {
      id: "reset-password",
      name: "Reset Password Link",
      description: "This email will we send be to Student, for getting password reset link.",
      enabled: false,
    },
    {
      id: "class-schedule",
      name: "New class schedule notification",
      description: "This email will be sent to the students when a new class is scheduled for them",
      enabled: true,
    },
    {
      id: "manual-reminders",
      name: "Class manual reminders",
      description: "This email will be sent to the students when a reminder is manually triggered using the Send Reminder functionality",
      enabled: true,
    },
    {
      id: "class-update",
      name: "Class update/reschedule notification",
      description: "This email will be sent to the students when the class is updated or rescheduled",
      enabled: true,
    },
    {
      id: "class-cancel",
      name: "Class cancellation notification",
      description: "This email will be sent to the students when the class is cancelled",
      enabled: false,
    },
    {
      id: "class-reminder",
      name: "Class Reminder",
      description: "This reminder email will be sent to student twice 1 hr & 1 day before the class start time.",
      enabled: false,
    },
    {
      id: "class-started",
      name: "Live class started reminder",
      description: "This reminder will be sent to the student when the class is started by admin/tutors.",
      enabled: false,
    },
  ]);

  const toggleEmailTemplate = (id: string) => {
    setEmailTemplates((prev) =>
      prev.map((template) =>
        template.id === id
          ? { ...template, enabled: !template.enabled }
          : template
      )
    );
  };

  const handleEditTemplate = (id: string, recipient: string = "Student") => {
    toast({
      title: "Edit Template",
      description: `Opening template editor for ${id}`,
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
      <h1 className="text-2xl font-bold mb-6">Email Settings</h1>

      <Tabs defaultValue="general" className="w-full">
        <TabsList className="border-b mb-6">
          <TabsTrigger value="general" className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none">
            General
          </TabsTrigger>
          <TabsTrigger value="course-welcome" className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none">
            Course Welcome
          </TabsTrigger>
          <TabsTrigger value="discussions" className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none">
            Discussions
          </TabsTrigger>
          <TabsTrigger value="results" className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none">
            Results
          </TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-4">
          {emailTemplates.map((template) => (
            <Card key={template.id} className="p-4 border-t-0 border-x-0 border-b">
              <div className="flex justify-between items-center">
                <div className="space-y-1">
                  <h3 className="font-medium">{template.name}</h3>
                  <p className="text-sm text-muted-foreground">{template.description}</p>
                </div>
                <div className="flex items-center gap-4">
                  <Switch
                    checked={template.enabled}
                    onCheckedChange={() => toggleEmailTemplate(template.id)}
                  />
                  <Button 
                    variant="outline" 
                    onClick={() => handleEditTemplate(template.id)}
                  >
                    Edit
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="course-welcome">
          <div className="text-center py-10">
            <p className="text-muted-foreground">Course welcome email templates will be displayed here.</p>
          </div>
        </TabsContent>

        <TabsContent value="discussions">
          <div className="text-center py-10">
            <p className="text-muted-foreground">Discussion notification email templates will be displayed here.</p>
          </div>
        </TabsContent>

        <TabsContent value="results">
          <div className="text-center py-10">
            <p className="text-muted-foreground">Results notification email templates will be displayed here.</p>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
};

export default EmailNotification;
