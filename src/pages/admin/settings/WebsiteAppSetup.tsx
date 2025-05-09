
import { useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsItem, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { toast } from "@/hooks/use-toast";
import { ChevronRight } from "lucide-react";

const WebsiteAppSetup = () => {
  const [primaryField, setPrimaryField] = useState<string>("contact");
  const [allowMobileApp, setAllowMobileApp] = useState<boolean>(true);
  const [enableCategorySignup, setEnableCategorySignup] = useState<boolean>(false);
  const [loginMethods, setLoginMethods] = useState({
    google: true,
    otp: false,
    twoFactor: false
  });

  const handleSaveChanges = () => {
    toast({
      title: "Changes Saved",
      description: "Your website and app settings have been updated successfully."
    });
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Website & App Setup</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Configure your website's design, colour theme and settings for a personalised user experience
            </p>
          </div>
          <Button variant="outline" className="flex items-center gap-2">
            Open Website Builder
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <Tabs defaultValue="general-settings" className="w-full">
          <TabsList className="bg-transparent border-b rounded-none h-auto">
            <TabsTrigger 
              value="general-settings" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              General settings
            </TabsTrigger>
            <TabsTrigger 
              value="website" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Website
            </TabsTrigger>
            <TabsTrigger 
              value="brand-settings" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Brand settings
            </TabsTrigger>
            <TabsTrigger 
              value="social-media" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Social media
            </TabsTrigger>
            <TabsTrigger 
              value="policies" 
              className="py-2 px-4 data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none"
            >
              Policies
            </TabsTrigger>
          </TabsList>

          <TabsContent value="general-settings" className="mt-6 space-y-6">
            <Accordion type="single" collapsible defaultValue="sign-up" className="w-full">
              <AccordionItem value="sign-up" className="border bg-white rounded-md mb-4">
                <AccordionTrigger className="px-4 py-3 hover:no-underline">
                  <span className="font-medium">Sign-up and login</span>
                </AccordionTrigger>
                <AccordionContent className="px-4 py-4 space-y-6">
                  <div className="space-y-4">
                    <h3 className="text-base font-medium">Learner sign-up primary field</h3>
                    <RadioGroup 
                      defaultValue={primaryField} 
                      onValueChange={setPrimaryField}
                      className="flex gap-8"
                    >
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="contact" id="contact-number" />
                        <Label htmlFor="contact-number">Contact Number</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="email" id="email-address" />
                        <Label htmlFor="email-address">Email address</Label>
                      </div>
                    </RadioGroup>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-start space-x-3">
                      <Checkbox 
                        id="allow-mobile-signup" 
                        checked={allowMobileApp}
                        onCheckedChange={(checked) => setAllowMobileApp(!!checked)} 
                      />
                      <div>
                        <label htmlFor="allow-mobile-signup" className="text-base font-medium cursor-pointer">
                          Allow sign-ups from mobile application
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-base font-medium">Login and Sign-up modes</h3>
                    <p className="text-sm text-muted-foreground">Enable the option to view additional settings around them.</p>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                      <Card className="p-4 border relative">
                        <div className="absolute top-4 right-4">
                          <Checkbox 
                            checked={loginMethods.google}
                            onCheckedChange={(checked) => 
                              setLoginMethods({...loginMethods, google: !!checked})
                            } 
                          />
                        </div>
                        <div className="flex items-center space-x-3 mb-4">
                          <div className="bg-white p-1 border rounded-md">
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
                              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                              <path fill="none" d="M1 1h22v22H1z"/>
                            </svg>
                          </div>
                          <span className="font-medium">Google SSO</span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Enable learners to login or sign-up using their Google accounts
                        </p>
                      </Card>

                      <Card className="p-4 border relative">
                        <div className="absolute top-4 right-4">
                          <Checkbox 
                            checked={loginMethods.otp}
                            onCheckedChange={(checked) => 
                              setLoginMethods({...loginMethods, otp: !!checked})
                            }
                          />
                        </div>
                        <div className="flex items-center space-x-3 mb-4">
                          <div className="bg-white p-1 border rounded-md">
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M8 7v7c0 .75.06 1.47.17 2.17" />
                              <path d="M8 10h8" />
                              <path d="M16 7v6.17c0 2.66-1.14 5.17-3.17 6.83" />
                              <path d="M18 18h-5" />
                              <path d="M5 18h2" />
                            </svg>
                          </div>
                          <span className="font-medium">OTP based</span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Users will be asked to verify their primary sign-up fields during login
                        </p>
                      </Card>

                      <Card className="p-4 border relative">
                        <div className="absolute top-4 right-4">
                          <Checkbox 
                            checked={loginMethods.twoFactor}
                            onCheckedChange={(checked) => 
                              setLoginMethods({...loginMethods, twoFactor: !!checked})
                            }
                          />
                        </div>
                        <div className="flex items-center space-x-3 mb-4">
                          <div className="bg-white p-1 border rounded-md">
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                              <path d="m9 12 2 2 4-4" />
                            </svg>
                          </div>
                          <span className="font-medium">Two-factor authentication (2FA)</span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Users will be asked to login using their password first and then verify the OTP
                        </p>
                      </Card>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-base font-medium">Category-based signup</h3>
                    <p className="text-sm text-muted-foreground">
                      Learners will be asked to select a category while signing up on the platform. They will only be able to see the courses and content relevant to the category they have selected.
                    </p>
                    <div className="flex items-start space-x-3">
                      <Checkbox 
                        id="enable-category-signup" 
                        checked={enableCategorySignup}
                        onCheckedChange={(checked) => setEnableCategorySignup(!!checked)}
                      />
                      <label htmlFor="enable-category-signup" className="text-base cursor-pointer">
                        Enable category signup
                      </label>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="security-privacy" className="border bg-white rounded-md mb-4">
                <AccordionTrigger className="px-4 py-3 hover:no-underline">
                  <span className="font-medium">Security and Privacy</span>
                </AccordionTrigger>
                <AccordionContent className="px-4 py-4">
                  <p className="text-muted-foreground">
                    Security and privacy settings will be configured here.
                  </p>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="miscellaneous" className="border bg-white rounded-md">
                <AccordionTrigger className="px-4 py-3 hover:no-underline">
                  <span className="font-medium">Miscellaneous</span>
                </AccordionTrigger>
                <AccordionContent className="px-4 py-4">
                  <p className="text-muted-foreground">
                    Miscellaneous settings will be configured here.
                  </p>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            <div className="flex justify-start">
              <Button onClick={handleSaveChanges}>Save Changes</Button>
            </div>
          </TabsContent>

          <TabsContent value="website" className="mt-6">
            <div className="text-center py-10 bg-white rounded-md border">
              <p className="text-muted-foreground">Website settings will be displayed here.</p>
            </div>
          </TabsContent>

          <TabsContent value="brand-settings" className="mt-6">
            <div className="text-center py-10 bg-white rounded-md border">
              <p className="text-muted-foreground">Brand settings will be displayed here.</p>
            </div>
          </TabsContent>

          <TabsContent value="social-media" className="mt-6">
            <div className="text-center py-10 bg-white rounded-md border">
              <p className="text-muted-foreground">Social media settings will be displayed here.</p>
            </div>
          </TabsContent>

          <TabsContent value="policies" className="mt-6">
            <div className="text-center py-10 bg-white rounded-md border">
              <p className="text-muted-foreground">Policy settings will be displayed here.</p>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
};

export default WebsiteAppSetup;
