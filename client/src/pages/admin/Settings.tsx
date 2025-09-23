
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { 
  Tabs, 
  TabsContent, 
  TabsList, 
  TabsTrigger 
} from "@/components/ui/tabs";
import { 
  Form, 
  FormControl, 
  FormDescription, 
  FormField, 
  FormItem, 
  FormLabel, 
  FormMessage 
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Settings as SettingsIcon, Video, Webhook, Key } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

const generalSettingsSchema = z.object({
  siteName: z.string().min(1, "Site name is required"),
  contactEmail: z.string().email("Must be a valid email"),
  enableRegistration: z.boolean().default(true),
});

const zoomSchema = z.object({
  client_id: z.string().min(1, { message: "Client ID is required" }),
  client_secret: z.string().min(1, { message: "Client Secret is required" }),
  account_id: z.string().min(1, { message: "Account ID is required" }),
  active: z.boolean().default(true),
});

const Settings = () => {
  const [activeTab, setActiveTab] = useState("general");
  const [isLoading, setIsLoading] = useState(false);
  const [zoomConfig, setZoomConfig] = useState(null);

  const generalForm = useForm({
    resolver: zodResolver(generalSettingsSchema),
    defaultValues: {
      siteName: "Pregnancy 101",
      contactEmail: "admin@pregnancy101.com",
      enableRegistration: true,
    },
  });

  const zoomForm = useForm({
    resolver: zodResolver(zoomSchema),
    defaultValues: {
      client_id: "",
      client_secret: "",
      account_id: "",
      active: true,
    },
  });

  useEffect(() => {
    const fetchZoomConfig = async () => {
      try {
        const { data, error } = await supabase
          .from("zoom_integration")
          .select("*")
          .maybeSingle();

        if (error) {
          console.error("Error fetching Zoom config:", error);
          return;
        }

        if (data) {
          setZoomConfig(data);
          zoomForm.reset({
            client_id: data.client_id || "",
            client_secret: data.client_secret || "",
            account_id: data.account_id || "",
            active: true,
          });
        }
      } catch (error) {
        console.error("Error:", error);
      }
    };

    fetchZoomConfig();
  }, []);

  const handleGeneralSubmit = (values) => {
    console.log("General settings values:", values);
    toast.success("Settings saved successfully!");
  };

  const handleZoomSubmit = async (values) => {
    try {
      setIsLoading(true);
      const { client_id, client_secret, account_id, active } = values;

      if (zoomConfig) {
        // Update existing config
        const { error } = await supabase
          .from("zoom_integration")
          .update({
            client_id,
            client_secret,
            account_id,
            updated_at: new Date().toISOString(),
          })
          .eq("id", zoomConfig.id);

        if (error) throw error;
      } else {
        // Insert new config
        const { error } = await supabase.from("zoom_integration").insert({
          client_id,
          client_secret,
          account_id,
        });

        if (error) throw error;
      }

      toast.success("Zoom integration settings saved!");
      
      // Refresh the data
      const { data } = await supabase
        .from("zoom_integration")
        .select("*")
        .maybeSingle();
        
      setZoomConfig(data);
    } catch (error) {
      console.error("Error saving Zoom config:", error);
      toast.error("Failed to save Zoom integration settings");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">System Settings</h1>
          <p className="text-gray-600 text-sm">
            Configure system-wide settings and integrations
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="general" className="flex items-center gap-2">
            <SettingsIcon className="h-4 w-4" />
            <span>General</span>
          </TabsTrigger>
          <TabsTrigger value="zoom" className="flex items-center gap-2">
            <Video className="h-4 w-4" />
            <span>Zoom Integration</span>
          </TabsTrigger>
          <TabsTrigger value="api" className="flex items-center gap-2">
            <Key className="h-4 w-4" />
            <span>API Keys</span>
          </TabsTrigger>
          <TabsTrigger value="webhooks" className="flex items-center gap-2">
            <Webhook className="h-4 w-4" />
            <span>Webhooks</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle>General Settings</CardTitle>
              <CardDescription>
                Configure basic system settings and defaults
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...generalForm}>
                <form
                  onSubmit={generalForm.handleSubmit(handleGeneralSubmit)}
                  className="space-y-6"
                >
                  <FormField
                    control={generalForm.control}
                    name="siteName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Site Name</FormLabel>
                        <FormControl>
                          <Input {...field} />
                        </FormControl>
                        <FormDescription>
                          The name of your learning platform
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={generalForm.control}
                    name="contactEmail"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Contact Email</FormLabel>
                        <FormControl>
                          <Input type="email" {...field} />
                        </FormControl>
                        <FormDescription>
                          Primary contact email for system notifications
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={generalForm.control}
                    name="enableRegistration"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                        <div className="space-y-0.5">
                          <FormLabel>Public Registration</FormLabel>
                          <FormDescription>
                            Allow users to register accounts
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <Button type="submit">Save General Settings</Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="zoom">
          <Card>
            <CardHeader>
              <CardTitle>Zoom Integration</CardTitle>
              <CardDescription>
                Connect your Zoom account to create and manage meetings for classes
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...zoomForm}>
                <form
                  onSubmit={zoomForm.handleSubmit(handleZoomSubmit)}
                  className="space-y-6"
                >
                  <FormField
                    control={zoomForm.control}
                    name="client_id"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Client ID</FormLabel>
                        <FormControl>
                          <Input placeholder="Enter your Zoom Client ID" {...field} />
                        </FormControl>
                        <FormDescription>
                          Your Zoom OAuth Client ID from the Zoom Developer Portal
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={zoomForm.control}
                    name="client_secret"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Client Secret</FormLabel>
                        <FormControl>
                          <Input
                            type="password"
                            placeholder="Enter your Client Secret"
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          Your Zoom OAuth Client Secret from the Zoom Developer Portal
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={zoomForm.control}
                    name="account_id"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Account ID</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Enter your Zoom Account ID"
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          Your Zoom Account ID from the Zoom Developer Portal
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={zoomForm.control}
                    name="active"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                        <div className="space-y-0.5">
                          <FormLabel>Active</FormLabel>
                          <FormDescription>
                            Enable Zoom integration for classes
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <Button type="submit" disabled={isLoading}>
                    {isLoading ? "Saving..." : "Save Zoom Settings"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="api">
          <Card>
            <CardHeader>
              <CardTitle>API Keys</CardTitle>
              <CardDescription>
                Manage API keys for third-party integrations
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="p-8 text-center">
                <h3 className="text-lg font-semibold mb-2">Coming Soon</h3>
                <p className="text-gray-500">
                  API key management functionality will be available in a future update.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="webhooks">
          <Card>
            <CardHeader>
              <CardTitle>Webhooks</CardTitle>
              <CardDescription>
                Configure webhooks to integrate with other services
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="p-8 text-center">
                <h3 className="text-lg font-semibold mb-2">Coming Soon</h3>
                <p className="text-gray-500">
                  Webhook configuration will be available in a future update.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
};

export default Settings;
