
import { useState, useEffect } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { supabase } from "@/integrations/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Webhook, ChevronDown, ChevronRight, AlertCircle } from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PaymentService } from "@/services/PaymentService";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

// Define schema for Razorpay integration settings
interface RazorpaySettings {
  id?: string;
  key_id: string;
  key_secret: string;
  active: boolean;
}

// Define schema for Zoom integration settings
interface ZoomSettings {
  id?: string;
  client_id: string;
  client_secret: string;
  account_id: string;
  active: boolean;
}

const razorpaySchema = z.object({
  key_id: z.string().min(1, { message: "API Key ID is required" }),
  key_secret: z.string().min(1, { message: "API Key Secret is required" }),
  active: z.boolean().default(true),
});

const zoomSchema = z.object({
  client_id: z.string().min(1, { message: "Client ID is required" }),
  client_secret: z.string().min(1, { message: "Client Secret is required" }),
  account_id: z.string().min(1, { message: "Account ID is required" }),
  active: z.boolean().default(true),
});

const webhookSchema = z.object({
  url: z.string().url({ message: "Must be a valid URL" }),
  event: z.string().min(1, { message: "Event is required" }),
  active: z.boolean().default(true),
});

const Integrations = () => {
  const [activeTab, setActiveTab] = useState("razorpay");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomConfig, setZoomConfig] = useState<ZoomSettings | null>(null);
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpaySettings | null>(null);

  // Initialize the forms
  const razorpayForm = useForm<z.infer<typeof razorpaySchema>>({
    resolver: zodResolver(razorpaySchema),
    defaultValues: {
      key_id: "",
      key_secret: "",
      active: true,
    },
  });

  const zoomForm = useForm<z.infer<typeof zoomSchema>>({
    resolver: zodResolver(zoomSchema),
    defaultValues: {
      client_id: "",
      client_secret: "",
      account_id: "",
      active: true,
    },
  });

  const webhookForm = useForm<z.infer<typeof webhookSchema>>({
    resolver: zodResolver(webhookSchema),
    defaultValues: {
      url: "",
      event: "enrollment.created",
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
          setZoomConfig(data as ZoomSettings);
          zoomForm.reset({
            client_id: data.client_id || "",
            client_secret: data.client_secret || "",
            account_id: data.account_id || "",
            active: data.active !== undefined ? data.active : true,
          });
        }
      } catch (error) {
        console.error("Error:", error);
      }
    };

    const fetchRazorpayConfig = async () => {
      try {
        setError(null);
        console.log("Fetching Razorpay configuration...");
        // Try to fetch from our razorpay_integration table
        const { data, error } = await supabase
          .from("razorpay_integration")
          .select("*")
          .maybeSingle();

        if (error && error.code !== 'PGRST116') {  // PGRST116 is "no rows returned" which is fine for a first-time setup
          console.error("Error fetching Razorpay config:", error);
          return;
        }

        console.log("Razorpay data from database:", data);

        if (data) {
          setRazorpayConfig(data as RazorpaySettings);
          razorpayForm.reset({
            key_id: data.key_id || "",
            key_secret: data.key_secret || "",
            active: data.active !== undefined ? data.active : true,
          });
        }
      } catch (error) {
        console.error("Error fetching Razorpay config:", error);
      }
    };

    fetchZoomConfig();
    fetchRazorpayConfig();
  }, []);

  const handleRazorpaySubmit = async (values: z.infer<typeof razorpaySchema>) => {
    try {
      setIsLoading(true);
      setError(null);
      const { key_id, key_secret, active } = values;

      // Clear any cached configuration
      await PaymentService.clearRazorpayConfigCache();

      let result;
      if (razorpayConfig?.id) {
        // Update existing config
        result = await supabase
          .from("razorpay_integration")
          .update({
            key_id,
            key_secret,
            active,
            updated_at: new Date().toISOString(),
          })
          .eq("id", razorpayConfig.id);
      } else {
        // Insert new config
        result = await supabase
          .from("razorpay_integration")
          .insert({
            key_id,
            key_secret,
            active,
            updated_at: new Date().toISOString(),
          });
      }

      if (result.error) {
        console.error("Error saving Razorpay config:", result.error);
        setError(`Failed to save Razorpay settings: ${result.error.message}`);
        toast.error("Failed to save Razorpay integration settings");
        return;
      }

      toast.success("Razorpay integration settings saved successfully!");
      
      // Refresh the data
      const { data, error: fetchError } = await supabase
        .from("razorpay_integration")
        .select("*")
        .maybeSingle();
        
      if (fetchError) {
        console.error("Error fetching updated Razorpay config:", fetchError);
      } else if (data) {
        setRazorpayConfig(data as RazorpaySettings);
      }
    } catch (error) {
      console.error("Error saving Razorpay config:", error);
      setError(`An unexpected error occurred: ${error instanceof Error ? error.message : String(error)}`);
      toast.error("Failed to save Razorpay integration settings");
    } finally {
      setIsLoading(false);
    }
  };

  const handleZoomSubmit = async (values: z.infer<typeof zoomSchema>) => {
    try {
      setIsLoading(true);
      setError(null);
      const { client_id, client_secret, account_id, active } = values;

      let result;
      if (zoomConfig?.id) {
        // Update existing config
        result = await supabase
          .from("zoom_integration")
          .update({
            client_id,
            client_secret,
            account_id,
            active,
            updated_at: new Date().toISOString(),
          })
          .eq("id", zoomConfig.id);
      } else {
        // Insert new config
        result = await supabase.from("zoom_integration").insert({
          client_id,
          client_secret,
          account_id,
          active,
        });
      }

      if (result.error) {
        console.error("Error saving Zoom config:", result.error);
        setError(`Failed to save Zoom settings: ${result.error.message}`);
        toast.error("Failed to save Zoom integration settings");
        return;
      }

      toast.success("Zoom integration settings saved!");
      
      // Refresh the data
      const { data, error: fetchError } = await supabase
        .from("zoom_integration")
        .select("*")
        .maybeSingle();
        
      if (fetchError) {
        console.error("Error fetching updated Zoom config:", fetchError);
      } else if (data) {
        setZoomConfig(data as ZoomSettings);
      }
    } catch (error) {
      console.error("Error saving Zoom config:", error);
      setError(`An unexpected error occurred: ${error instanceof Error ? error.message : String(error)}`);
      toast.error("Failed to save Zoom integration settings");
    } finally {
      setIsLoading(false);
    }
  };

  const handleWebhookSubmit = (values: z.infer<typeof webhookSchema>) => {
    console.log("Webhook values:", values);
    toast.success("Webhook settings saved!");
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Integrations</h1>
          <p className="text-sm text-gray-500">
            Connect third-party services with Pregnancy 101
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="razorpay">Razorpay</TabsTrigger>
          <TabsTrigger value="zoom">Zoom</TabsTrigger>
          <TabsTrigger value="webhooks">Webhooks</TabsTrigger>
        </TabsList>
        
        <TabsContent value="razorpay">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSignIcon />
                Razorpay Integration
              </CardTitle>
              <CardDescription>
                Connect your Razorpay account to accept payments
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...razorpayForm}>
                <form 
                  onSubmit={razorpayForm.handleSubmit(handleRazorpaySubmit)} 
                  className="space-y-6"
                >
                  <FormField
                    control={razorpayForm.control}
                    name="key_id"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>API Key ID</FormLabel>
                        <FormControl>
                          <Input placeholder="rzp_live_..." {...field} />
                        </FormControl>
                        <FormDescription>
                          Your Razorpay API Key ID
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={razorpayForm.control}
                    name="key_secret"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>API Key Secret</FormLabel>
                        <FormControl>
                          <Input 
                            type="password" 
                            placeholder="Enter your API Key Secret" 
                            {...field} 
                          />
                        </FormControl>
                        <FormDescription>
                          Your Razorpay API Key Secret
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={razorpayForm.control}
                    name="active"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                          <FormLabel>Active</FormLabel>
                          <FormDescription>
                            Enable Razorpay payment processing
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" disabled={isLoading}>
                    {isLoading ? "Saving..." : "Save Razorpay Settings"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="zoom">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <VideoIcon />
                Zoom Integration
              </CardTitle>
              <CardDescription>
                Connect your Zoom account to create and manage meetings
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
                          Your Zoom OAuth Client ID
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
                          Your Zoom OAuth Client Secret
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
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                          <FormLabel>Active</FormLabel>
                          <FormDescription>
                            Enable Zoom meeting creation
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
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
        
        <TabsContent value="webhooks">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Webhook className="h-5 w-5" />
                Webhooks
              </CardTitle>
              <CardDescription>
                Configure webhooks to integrate with other services
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...webhookForm}>
                <form 
                  onSubmit={webhookForm.handleSubmit(handleWebhookSubmit)} 
                  className="space-y-6"
                >
                  <FormField
                    control={webhookForm.control}
                    name="url"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Webhook URL</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="https://your-service.com/webhook" 
                            {...field} 
                          />
                        </FormControl>
                        <FormDescription>
                          The URL where webhook events will be sent
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={webhookForm.control}
                    name="event"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Event Type</FormLabel>
                        <FormControl>
                          <select
                            className="w-full p-2 border border-gray-300 rounded-md"
                            {...field}
                          >
                            <option value="enrollment.created">Enrollment Created</option>
                            <option value="payment.successful">Payment Successful</option>
                            <option value="class.scheduled">Class Scheduled</option>
                            <option value="user.registered">User Registered</option>
                          </select>
                        </FormControl>
                        <FormDescription>
                          The type of event to trigger this webhook
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={webhookForm.control}
                    name="active"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                          <FormLabel>Active</FormLabel>
                          <FormDescription>
                            Enable this webhook
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit">Save Webhook</Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

// Custom icons for the integration types
const DollarSignIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
  </svg>
);

const VideoIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m22 8-6 4 6 4V8Z" />
    <rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
  </svg>
);

export default Integrations;
