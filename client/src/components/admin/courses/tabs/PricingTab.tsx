
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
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

interface PlanFormData {
  name: string;
  price: number;
  type: "one-time" | "subscription";
  expiry_duration: string;
  expiry_unit: "days" | "months" | "years";
  currency: string;
  is_active: boolean;
}

export const PricingTab = ({ courseId, pricingPlans: initialPricingPlans, isPublished, onUpdateSuccess }: PricingTabProps) => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>(initialPricingPlans);
  
  const form = useForm<PlanFormData>({
    defaultValues: {
      name: "Standard Plan",
      price: 499,
      type: "one-time",
      expiry_duration: "12",
      expiry_unit: "months",
      currency: "INR",
      is_active: true
    }
  });
  
  const handleCreatePlan = async (data: PlanFormData) => {
    setIsLoading(true);
    
    try {
      const { error } = await supabase
        .from('pricing_plans')
        .insert({
          course_id: courseId,
          name: data.name,
          price: data.price,
          expiry_duration: data.expiry_duration,
          expiry_unit: data.expiry_unit,
          type: data.type,
          currency: data.currency,
          is_active: data.is_active
        });
        
      if (error) {
        throw error;
      }
      
      toast.success("Pricing plan created successfully");
      setIsDialogOpen(false);
      form.reset();
      
      // Refresh the plans
      onUpdateSuccess();
    } catch (error) {
      console.error("Error creating pricing plan:", error);
      toast.error("Failed to create pricing plan");
    } finally {
      setIsLoading(false);
    }
  };
  
  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <div>
          <h2 className="text-xl font-semibold">Pricing Plans</h2>
          <p className="text-sm text-gray-500">Manage pricing options for your course</p>
        </div>
        <Button 
          onClick={() => setIsDialogOpen(true)}
          disabled={!isPublished}
        >
          + Add Plan
        </Button>
      </div>
      
      {!isPublished && (
        <div className="bg-amber-50 border border-amber-200 rounded-md p-4 mb-6">
          <p className="text-amber-800">
            You need to publish the course before adding pricing plans.
          </p>
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">Sr.</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Price</TableHead>
            <TableHead>Expiry</TableHead>
            <TableHead className="w-24">Actions</TableHead>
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
                <TableCell>{plan.expiry || "No expiry"}</TableCell>
                <TableCell>
                  <button className="text-gray-500">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="1"></circle>
                      <circle cx="19" cy="12" r="1"></circle>
                      <circle cx="5" cy="12" r="1"></circle>
                    </svg>
                  </button>
                </TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={6} className="text-center py-8">
                No pricing plans found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      
      {/* Add Pricing Plan Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>Add Pricing Plan</DialogTitle>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreatePlan)} className="space-y-6">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Plan Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter plan name" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem className="space-y-3">
                    <FormLabel>Plan Type</FormLabel>
                    <FormControl>
                      <RadioGroup
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                        className="flex flex-col space-y-1"
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="one-time" id="one-time" />
                          <Label htmlFor="one-time">One-time payment</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="subscription" id="subscription" />
                          <Label htmlFor="subscription">Subscription</Label>
                        </div>
                      </RadioGroup>
                    </FormControl>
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
                        <Input 
                          type="number" 
                          placeholder="Enter price" 
                          {...field}
                          onChange={(e) => field.onChange(Number(e.target.value))}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="currency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Currency</FormLabel>
                      <Select 
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select currency" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="INR">INR (₹)</SelectItem>
                          <SelectItem value="USD">USD ($)</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="expiry_duration"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Validity Duration</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          placeholder="Enter duration" 
                          {...field}
                          min="1"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="expiry_unit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Validity Unit</FormLabel>
                      <Select 
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                      >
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
                    </FormItem>
                  )}
                />
              </div>
              
              <FormField
                control={form.control}
                name="is_active"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                    <div className="space-y-0.5">
                      <FormLabel className="text-base">Active Status</FormLabel>
                      <FormDescription>
                        Enable or disable this pricing plan.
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

              <DialogFooter>
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setIsDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit"
                  disabled={isLoading}
                >
                  {isLoading ? "Creating..." : "Create Plan"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
};
