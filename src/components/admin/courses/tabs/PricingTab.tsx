
import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"; // Added FormMessage
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"; // Added Select components
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { supabase } from "@/integrations/supabase/client";
import { zodResolver } from '@hookform/resolvers/zod'; // For Zod schema validation
import * as z from 'zod'; // For Zod schema definition

interface PricingPlan {
  id: string;
  name: string;
  type: string; // e.g., 'one-time', 'subscription'
  price: number;
  currency: string; // Added currency
  expiry_duration: string | null; // e.g., '30 days', '1 year'
  expiry_unit: string | null; // e.g., 'days', 'months', 'years'
  is_active: boolean;
  course_id: string; // Ensure this is passed or available
}

interface PricingTabProps {
  courseId: string;
  pricingPlans: PricingPlan[];
  isPublished: boolean;
  onUpdateSuccess: () => void; // Callback to refresh pricing plans list
}

// Zod schema for form validation
const pricingPlanSchema = z.object({
  name: z.string().min(1, { message: "Plan name is required" }),
  type: z.enum(["one-time", "subscription"], { message: "Invalid plan type" }),
  price: z.coerce.number().min(0, { message: "Price must be a positive number" }),
  currency: z.string().min(3, { message: "Currency code is required (e.g., USD, INR)" }).max(3),
  expiry_duration: z.coerce.number().optional().nullable(),
  expiry_unit: z.enum(["days", "months", "years"]).optional().nullable(),
  is_active: z.boolean().default(true),
});

type PricingPlanFormData = z.infer<typeof pricingPlanSchema>;

export const PricingTab = ({ courseId, pricingPlans: initialPricingPlans, isPublished, onUpdateSuccess }: PricingTabProps) => {
  const [publishSettings, setPublishSettings] = useState({
    web: true,
    android: false,
    ios: false,
    enableFreePreview: false,
    onDemandCourse: false,
    featured: false
  });

  const [isPlanDialogOpen, setIsPlanDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PricingPlan | null>(null);
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>(initialPricingPlans);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setPricingPlans(initialPricingPlans);
  }, [initialPricingPlans]);

  const form = useForm<PricingPlanFormData>({
    resolver: zodResolver(pricingPlanSchema),
    defaultValues: {
      name: "",
      type: "one-time",
      price: 0,
      currency: "USD", // Default currency
      expiry_duration: undefined,
      expiry_unit: undefined,
      is_active: true,
    },
  });

  const handlePublishSettingChange = (name: string, checked: boolean) => {
    setPublishSettings(prev => ({ ...prev, [name]: checked }));
  };

  const handlePublishCourse = async () => {
    if (!courseId) return;
    setIsLoading(true);
    try {
      const { error } = await supabase
        .from("courses")
        .update({
          is_published: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", courseId);
      if (error) throw error;
      toast.success("Course published successfully");
      onUpdateSuccess(); // This should ideally refresh the isPublished prop
    } catch (error) {
      console.error("Error publishing course:", error);
      toast.error("Error publishing course");
    } finally {
      setIsLoading(false);
    }
  };

  const handleUnpublishCourse = async () => {
    if (!courseId) return;
    setIsLoading(true);
    try {
      const { error } = await supabase
        .from("courses")
        .update({
          is_published: false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", courseId);
      if (error) throw error;
      toast.success("Course unpublished successfully");
      onUpdateSuccess(); // This should ideally refresh the isPublished prop
    } catch (error) {
      console.error("Error unpublishing course:", error);
      toast.error("Error unpublishing course");
    } finally {
      setIsLoading(false);
    }
  };

  const openPlanDialog = (plan: PricingPlan | null) => {
    if (plan) {
      setEditingPlan(plan);
      form.reset({
        name: plan.name,
        type: plan.type as "one-time" | "subscription",
        price: plan.price,
        currency: plan.currency || "USD",
        expiry_duration: plan.expiry_duration ? parseInt(plan.expiry_duration) : undefined,
        expiry_unit: plan.expiry_unit as "days" | "months" | "years" | undefined,
        is_active: plan.is_active,
      });
    } else {
      setEditingPlan(null);
      form.reset(); // Reset to default values for new plan
    }
    setIsPlanDialogOpen(true);
  };

  const handleSavePlan = async (values: PricingPlanFormData) => {
    if (!courseId) {
      toast.error("Course ID is missing. Cannot save plan.");
      return;
    }
    setIsLoading(true);

    const planDataToSave = {
      ...values,
      course_id: courseId,
      price: Number(values.price), // Ensure price is a number
      expiry_duration: values.expiry_duration ? String(values.expiry_duration) : null,
      expiry_unit: values.expiry_duration && values.expiry_unit ? values.expiry_unit : null,
    };

    try {
      let error, data;
      if (editingPlan) {
        // Update existing plan
        ({ data, error } = await supabase
          .from("pricing_plans")
          .update(planDataToSave)
          .eq("id", editingPlan.id)
          .select()
          .single());
      } else {
        // Create new plan
        ({ data, error } = await supabase
          .from("pricing_plans")
          .insert(planDataToSave)
          .select()
          .single());
      }

      if (error) throw error;

      toast.success(`Pricing plan ${editingPlan ? "updated" : "created"} successfully!`);
      setIsPlanDialogOpen(false);
      onUpdateSuccess(); // Refresh the pricing plans list in the parent component
      form.reset();
    } catch (error: any) {
      console.error("Error saving pricing plan:", error);
      toast.error(error.message || `Failed to ${editingPlan ? "update" : "create"} pricing plan.`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="space-y-6">
          {/* Publish to platforms and other settings... (keeping existing code for brevity) */}
          <div>
            <h3 className="text-base font-medium mb-2">Publish to platforms</h3>
            <p className="text-sm text-gray-500 mb-4">The course will only be visible on the platforms selected</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Platform Checkboxes - Web, Android, iOS - existing code here */}
            </div>
          </div>
          <div className="space-y-3 pt-4">
            {/* Additional Settings - Free Preview, On-Demand, Featured - existing code here */}
          </div>

          {/* Pricing Plans */}
          <div className="pt-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-medium">Pricing Plans for this branch <span className="ml-2 bg-gray-200 px-2 py-1 rounded text-xs font-normal">{pricingPlans.length}</span></h3>
              <Button variant="outline" onClick={() => openPlanDialog(null)}>+ Create Plan</Button>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pricingPlans.length > 0 ? (
                  pricingPlans.map((plan) => (
                    <TableRow key={plan.id}>
                      <TableCell>{plan.name}</TableCell>
                      <TableCell>{plan.type}</TableCell>
                      <TableCell>{plan.currency} {plan.price}</TableCell>
                      <TableCell>{plan.expiry_duration ? `${plan.expiry_duration} ${plan.expiry_unit}` : "Never"}</TableCell>
                      <TableCell>{plan.is_active ? "Active" : "Inactive"}</TableCell>
                      <TableCell>
                        <Button variant="link" onClick={() => openPlanDialog(plan)} className="h-auto p-0">
                          Edit
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8">
                      No pricing plans found. Create one to make the course enrollable.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="pt-6 flex justify-end gap-4">
            <Button variant="outline" onClick={handleUnpublishCourse} disabled={isLoading || !isPublished}>Unpublish</Button>
            <Button onClick={handlePublishCourse} disabled={isLoading || isPublished}>Publish Course</Button>
          </div>
        </div>
      </CardContent>

      {/* Add/Edit Pricing Plan Dialog */}
      <Dialog open={isPlanDialogOpen} onOpenChange={setIsPlanDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingPlan ? "Edit" : "Create"} Pricing Plan</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSavePlan)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Plan Name</FormLabel>
                    <FormControl>
                      <Input placeholder="E.g., Standard Access, Premium Tier" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Plan Type</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select plan type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="one-time">One-time</SelectItem>
                        <SelectItem value="subscription">Subscription</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Price</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="0.00" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="currency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Currency</FormLabel>
                      <FormControl>
                        <Input placeholder="USD" {...field} maxLength={3}/>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="expiry_duration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Expiry Duration (Optional)</FormLabel>
                    <FormControl>
                      <Input type="number" placeholder="E.g., 30 (for 30 days)" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="expiry_unit"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Expiry Unit (if duration set)</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value ?? undefined} disabled={!form.watch("expiry_duration")}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select unit" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="days">Days</SelectItem>
                        <SelectItem value="months">Months</SelectItem>
                        <SelectItem value="years">Years</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="is_active"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 shadow">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>
                        Active Plan
                      </FormLabel>
                      <p className="text-xs text-muted-foreground">
                        Inactive plans will not be available for new enrollments.
                      </p>
                    </div>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsPlanDialogOpen(false)} disabled={isLoading}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isLoading || !form.formState.isValid}>
                  {isLoading ? (editingPlan ? "Saving..." : "Creating...") : (editingPlan ? "Save Changes" : "Create Plan")}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </Card>
  );
};
