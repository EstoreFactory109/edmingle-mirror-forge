
import { useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Pencil } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";

interface CustomField {
  id: string;
  name: string;
  type: string;
  websiteEnabled: boolean;
  websiteRequiredType: "before" | "after" | null;
  offlineEnabled: boolean;
  offlineRequiredType: "before" | "after" | null;
}

const FieldCustomisation = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("sign-up");
  
  // Sample data
  const fields: CustomField[] = [
    { 
      id: "username", 
      name: "Username", 
      type: "Text", 
      websiteEnabled: true, 
      websiteRequiredType: "after", 
      offlineEnabled: true, 
      offlineRequiredType: "after" 
    },
    { 
      id: "country", 
      name: "Country", 
      type: "Dropdown", 
      websiteEnabled: true, 
      websiteRequiredType: null, 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "mobile", 
      name: "Student Mobile Number", 
      type: "Number", 
      websiteEnabled: true, 
      websiteRequiredType: "before", 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "student-name", 
      name: "Student Name", 
      type: "Text", 
      websiteEnabled: true, 
      websiteRequiredType: "before", 
      offlineEnabled: true, 
      offlineRequiredType: "before" 
    },
    { 
      id: "birth-date", 
      name: "Date of Birth", 
      type: "Date", 
      websiteEnabled: false, 
      websiteRequiredType: null, 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "email", 
      name: "Student Email", 
      type: "Text", 
      websiteEnabled: true, 
      websiteRequiredType: "before", 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "gender", 
      name: "Gender", 
      type: "Dropdown", 
      websiteEnabled: false, 
      websiteRequiredType: null, 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "alt-contact", 
      name: "Alternate Contact", 
      type: "Number", 
      websiteEnabled: false, 
      websiteRequiredType: null, 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "address", 
      name: "Permanent Address", 
      type: "Text", 
      websiteEnabled: false, 
      websiteRequiredType: null, 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "city", 
      name: "City", 
      type: "Text", 
      websiteEnabled: false, 
      websiteRequiredType: null, 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "state", 
      name: "State", 
      type: "Dropdown", 
      websiteEnabled: false, 
      websiteRequiredType: null, 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "pincode", 
      name: "Pincode", 
      type: "Number", 
      websiteEnabled: false, 
      websiteRequiredType: null, 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
    { 
      id: "source", 
      name: "Student Source", 
      type: "Dropdown", 
      websiteEnabled: false, 
      websiteRequiredType: null, 
      offlineEnabled: true, 
      offlineRequiredType: null 
    },
  ];

  const filteredFields = fields.filter((field) =>
    field.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAddField = () => {
    toast({
      title: "Add Field",
      description: "Opening form to add a new custom field",
    });
  };

  const handleEditField = (id: string) => {
    toast({
      title: "Edit Field",
      description: `Opening editor for field ${id}`,
    });
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Field Customization</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Create custom fields for components across the platform
            </p>
          </div>
          <Button onClick={handleAddField}>+ Add Field</Button>
        </div>

        <Tabs defaultValue="sign-up" className="w-full" onValueChange={setActiveTab}>
          <TabsList className="bg-transparent border-b rounded-none overflow-x-auto flex-nowrap h-auto">
            <TabsTrigger 
              value="sign-up" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Sign up
            </TabsTrigger>
            <TabsTrigger 
              value="instructor" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Instructor
            </TabsTrigger>
            <TabsTrigger 
              value="course" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Course
            </TabsTrigger>
            <TabsTrigger 
              value="batch" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Batch
            </TabsTrigger>
            <TabsTrigger 
              value="certificate" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Certificate
            </TabsTrigger>
            <TabsTrigger 
              value="question" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Question
            </TabsTrigger>
            <TabsTrigger 
              value="announcement" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Announcement
            </TabsTrigger>
            <TabsTrigger 
              value="enquiry" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Enquiry
            </TabsTrigger>
          </TabsList>

          <div className="flex justify-between items-center my-4">
            <div className="flex items-center">
              <div className="text-sm font-medium">All fields</div>
              <div className="ml-2 h-6 w-6 rounded-full bg-gray-100 flex items-center justify-center text-sm font-medium">
                {filteredFields.length}
              </div>
            </div>
            <Button variant="outline" size="sm">
              Reorder
            </Button>
          </div>

          <div className="relative mb-4">
            <Input
              placeholder={`Search ${activeTab} fields`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="max-w-xs"
            />
          </div>

          <TabsContent value="sign-up" className="mt-0">
            <div className="bg-white rounded-lg border shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Field Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="min-w-[250px]">Website And App Signup</TableHead>
                    <TableHead className="min-w-[250px]">Offline Admission Form</TableHead>
                    <TableHead className="text-right">Edit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredFields.map((field) => (
                    <TableRow key={field.id}>
                      <TableCell>{field.name}</TableCell>
                      <TableCell>{field.type}</TableCell>
                      <TableCell>
                        <Badge 
                          variant={field.websiteEnabled ? "default" : "outline"}
                          className={
                            field.websiteEnabled 
                              ? "bg-green-100 text-green-800 hover:bg-green-100" 
                              : "bg-orange-100 text-orange-800 hover:bg-orange-100"
                          }
                        >
                          {field.websiteEnabled ? "ENABLED" : "DISABLED"}
                        </Badge>
                        {field.websiteRequiredType && (
                          <Badge className="ml-2 bg-red-100 text-red-800 hover:bg-red-100">
                            {field.websiteRequiredType === "before" ? "Before Signup" : "After Signup"}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge 
                          variant={field.offlineEnabled ? "default" : "outline"}
                          className={
                            field.offlineEnabled 
                              ? "bg-green-100 text-green-800 hover:bg-green-100" 
                              : "bg-orange-100 text-orange-800 hover:bg-orange-100"
                          }
                        >
                          {field.offlineEnabled ? "ENABLED" : "DISABLED"}
                        </Badge>
                        {field.offlineRequiredType && (
                          <Badge className="ml-2 bg-red-100 text-red-800 hover:bg-red-100">
                            {field.offlineRequiredType === "before" ? "Before Signup" : "After Signup"}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button 
                          variant="ghost" 
                          size="icon"
                          onClick={() => handleEditField(field.id)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {["instructor", "course", "batch", "certificate", "question", "announcement", "enquiry"].map((tab) => (
            <TabsContent key={tab} value={tab} className="mt-0">
              <div className="bg-white rounded-lg border p-8 text-center">
                <p className="text-muted-foreground">
                  {`No custom fields have been created for ${tab} yet.`}
                </p>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </AdminLayout>
  );
};

export default FieldCustomisation;
