
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar as CalendarIcon, Download, ChevronDown } from "lucide-react";
import { format, subDays } from "date-fns";
import { toast } from "sonner";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell,
  BarChart,
  Bar,
  Legend
} from "recharts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { DateRange } from "react-day-picker";

// Types
interface Payment {
  id: string;
  date: string;
  amount: number;
  status: string;
  student_name: string;
  course_name: string;
  payment_method: string;
}

interface RevenueData {
  date: string;
  revenue: number;
}

interface PaymentMethodData {
  name: string;
  value: number;
}

interface CourseRevenueData {
  name: string;
  revenue: number;
}

const Payments = () => {
  // State
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [revenueData, setRevenueData] = useState<RevenueData[]>([]);
  const [paymentMethodData, setPaymentMethodData] = useState<PaymentMethodData[]>([]);
  const [courseRevenueData, setCourseRevenueData] = useState<CourseRevenueData[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [successfulPayments, setSuccessfulPayments] = useState(0);
  const [failedPayments, setFailedPayments] = useState(0);
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: subDays(new Date(), 30),
    to: new Date()
  });

  // Load data on component mount
  useEffect(() => {
    fetchPayments();
  }, [dateRange]);

  // Handle date range changes properly
  const handleDateRangeChange = (range: { from: Date | undefined; to: Date | undefined }) => {
    setDateRange(range);
  };

  // Fetch payments data
  const fetchPayments = async () => {
    try {
      setLoading(true);

      // Prepare date range for query
      const fromDate = dateRange?.from ? format(dateRange.from, "yyyy-MM-dd") : undefined;
      const toDate = dateRange?.to ? format(dateRange.to, "yyyy-MM-dd") : undefined;

      // Get payments with joined data
      let query = supabase
        .from('payments')
        .select(`
          id,
          amount,
          status,
          payment_method,
          created_at,
          enrollments!inner (
            id,
            student_id,
            batch_id,
            pricing_plan_id
          )
        `).order('created_at', { ascending: false });

      // Apply date filter if dates are selected
      if (fromDate) {
        query = query.gte('created_at', `${fromDate}T00:00:00`);
      }
      if (toDate) {
        query = query.lte('created_at', `${toDate}T23:59:59`);
      }

      const { data: paymentsData, error } = await query;

      if (error) {
        toast.error("Error fetching payments data");
        console.error(error);
        return;
      }

      // Get additional data for each payment
      const enhancedPayments = await Promise.all(paymentsData.map(async (payment) => {
        // Get student info
        const { data: studentData } = await supabase
          .from('profiles')
          .select('first_name, last_name')
          .eq('id', payment.enrollments.student_id)
          .single();

        // Get course info through batch and pricing plan
        let courseName = "Unknown Course";
        
        // First try to get it through the batch
        const { data: batchData } = await supabase
          .from('batches')
          .select('courses(title)')
          .eq('id', payment.enrollments.batch_id)
          .maybeSingle();
          
        if (batchData?.courses?.title) {
          courseName = batchData.courses.title;
        } else {
          // Try through pricing plan
          const { data: pricingData } = await supabase
            .from('pricing_plans')
            .select('courses(title)')
            .eq('id', payment.enrollments.pricing_plan_id)
            .maybeSingle();
            
          if (pricingData?.courses?.title) {
            courseName = pricingData.courses.title;
          }
        }
        
        return {
          id: payment.id,
          date: payment.created_at,
          amount: payment.amount,
          status: payment.status,
          student_name: studentData ? `${studentData.first_name} ${studentData.last_name}` : "Unknown Student",
          course_name: courseName,
          payment_method: payment.payment_method || "Unknown Method"
        };
      }));

      setPayments(enhancedPayments);
      
      // Calculate dashboard data
      calculateDashboardData(enhancedPayments);
      
    } catch (error) {
      toast.error("Error fetching payments data");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Calculate dashboard data from payments
  const calculateDashboardData = (paymentsData: Payment[]) => {
    // Total revenue
    const total = paymentsData.reduce((sum, payment) => {
      if (payment.status === 'successful') {
        return sum + payment.amount;
      }
      return sum;
    }, 0);
    setTotalRevenue(total);
    
    // Successful vs failed payments
    const successful = paymentsData.filter(p => p.status === 'successful').length;
    const failed = paymentsData.filter(p => p.status === 'failed').length;
    setSuccessfulPayments(successful);
    setFailedPayments(failed);
    
    // Revenue by date (for line chart)
    const revenueByDate = new Map<string, number>();
    
    paymentsData.forEach(payment => {
      if (payment.status === 'successful') {
        const date = format(new Date(payment.date), 'MMM dd');
        revenueByDate.set(date, (revenueByDate.get(date) || 0) + payment.amount);
      }
    });
    
    const sortedRevenueData = Array.from(revenueByDate.entries())
      .map(([date, revenue]) => ({ date, revenue }))
      .sort((a, b) => {
        const dateA = new Date(a.date);
        const dateB = new Date(b.date);
        return dateA.getTime() - dateB.getTime();
      });
      
    setRevenueData(sortedRevenueData);
    
    // Revenue by payment method (for pie chart)
    const revenueByMethod = new Map<string, number>();
    
    paymentsData.forEach(payment => {
      if (payment.status === 'successful') {
        const method = payment.payment_method || 'Unknown';
        revenueByMethod.set(method, (revenueByMethod.get(method) || 0) + payment.amount);
      }
    });
    
    const paymentMethodDataArray = Array.from(revenueByMethod.entries())
      .map(([name, value]) => ({ name, value }));
      
    setPaymentMethodData(paymentMethodDataArray);
    
    // Revenue by course (for bar chart)
    const revenueByCourse = new Map<string, number>();
    
    paymentsData.forEach(payment => {
      if (payment.status === 'successful') {
        const course = payment.course_name;
        revenueByCourse.set(course, (revenueByCourse.get(course) || 0) + payment.amount);
      }
    });
    
    const courseRevenueDataArray = Array.from(revenueByCourse.entries())
      .map(([name, revenue]) => ({ name, revenue }))
      .sort((a, b) => b.revenue - a.revenue); // Sort by highest revenue
      
    setCourseRevenueData(courseRevenueDataArray);
  };
  
  // Format currency
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  };
  
  // Colors for the pie chart
  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];
  
  return (
    <AdminLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Payments & Revenue</h1>
        <p className="text-sm text-gray-500">
          Track all payment transactions and revenue
        </p>
      </div>
      
      {/* Date filter */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant={"outline"}
                className={cn(
                  "justify-start text-left font-normal w-full sm:w-[300px]",
                  !dateRange && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateRange?.from ? (
                  dateRange.to ? (
                    <>
                      {format(dateRange.from, "LLL dd, y")} -{" "}
                      {format(dateRange.to, "LLL dd, y")}
                    </>
                  ) : (
                    format(dateRange.from, "LLL dd, y")
                  )
                ) : (
                  <span>Filter by date</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                initialFocus
                mode="range"
                selected={dateRange}
                onSelect={handleDateRangeChange}
                numberOfMonths={2}
                className="p-3 pointer-events-auto"
              />
              <div className="p-3 border-t border-border flex justify-between">
                <Button 
                  variant="ghost" 
                  size="sm"
                  onClick={() => setDateRange(undefined)}
                >
                  Clear
                </Button>
                <Button 
                  size="sm"
                  onClick={() => {
                    setDateRange({
                      from: subDays(new Date(), 30),
                      to: new Date()
                    });
                  }}
                >
                  Last 30 Days
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          <Button variant="outline" className="flex items-center gap-2">
            <Download className="h-4 w-4" />
            <span>Export</span>
          </Button>
        </div>
      </div>
      
      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-3 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalRevenue)}</div>
            <p className="text-xs text-gray-500">
              {dateRange?.from && dateRange?.to ? (
                <>
                  From {format(dateRange.from, "LLL dd, y")} to{" "}
                  {format(dateRange.to, "LLL dd, y")}
                </>
              ) : (
                "Total"
              )}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Successful Payments</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{successfulPayments}</div>
            <p className="text-xs text-green-500">
              {((successfulPayments / (successfulPayments + failedPayments || 1)) * 100).toFixed(1)}% success rate
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Failed Payments</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{failedPayments}</div>
            <p className="text-xs text-red-500">
              {((failedPayments / (successfulPayments + failedPayments || 1)) * 100).toFixed(1)}% failure rate
            </p>
          </CardContent>
        </Card>
      </div>
      
      {/* First row of charts */}
      <div className="grid gap-6 md:grid-cols-2 mb-6">
        {/* Revenue Over Time Chart */}
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Revenue Over Time</CardTitle>
            <CardDescription>Daily revenue for the selected period</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {loading ? (
              <div className="flex items-center justify-center h-full">
                <p className="text-sm text-gray-500">Loading revenue data...</p>
              </div>
            ) : revenueData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  width={500}
                  height={300}
                  data={revenueData}
                  margin={{
                    top: 5,
                    right: 30,
                    left: 20,
                    bottom: 5,
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis tickFormatter={(value) => `₹${value}`} />
                  <Tooltip formatter={(value) => [`₹${value}`, "Revenue"]} />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    stroke="#8884d8"
                    activeDot={{ r: 8 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full">
                <p className="text-sm text-gray-500">No revenue data available</p>
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* Payment Methods Chart */}
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Payment Methods</CardTitle>
            <CardDescription>Revenue by payment method</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {loading ? (
              <div className="flex items-center justify-center h-full">
                <p className="text-sm text-gray-500">Loading payment method data...</p>
              </div>
            ) : paymentMethodData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentMethodData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {paymentMethodData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend />
                  <Tooltip formatter={(value) => [`₹${value}`, "Revenue"]} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full">
                <p className="text-sm text-gray-500">No payment method data available</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      
      {/* Course Revenue Chart */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Course Revenue</CardTitle>
          <CardDescription>Revenue breakdown by course</CardDescription>
        </CardHeader>
        <CardContent className="h-[300px]">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-sm text-gray-500">Loading course revenue data...</p>
            </div>
          ) : courseRevenueData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                width={500}
                height={300}
                data={courseRevenueData}
                margin={{
                  top: 5,
                  right: 30,
                  left: 20,
                  bottom: 5,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis tickFormatter={(value) => `₹${value}`} />
                <Tooltip formatter={(value) => [`₹${value}`, "Revenue"]} />
                <Bar dataKey="revenue" fill="#8884d8" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-full">
              <p className="text-sm text-gray-500">No course revenue data available</p>
            </div>
          )}
        </CardContent>
      </Card>
      
      {/* Payments Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row justify-between sm:items-center space-y-2 sm:space-y-0">
            <div>
              <CardTitle>Recent Payments</CardTitle>
              <CardDescription>All payment transactions</CardDescription>
            </div>
            <div className="flex items-center space-x-2">
              <Button variant="outline" size="sm">
                All
                <ChevronDown className="ml-2 h-4 w-4" />
              </Button>
              <Input
                placeholder="Search payments..."
                className="max-w-[200px]"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8">
                    Loading payments...
                  </TableCell>
                </TableRow>
              ) : payments.length > 0 ? (
                payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>{format(new Date(payment.date), "MMM dd, yyyy")}</TableCell>
                    <TableCell className="font-medium">{payment.student_name}</TableCell>
                    <TableCell>{payment.course_name}</TableCell>
                    <TableCell>{payment.payment_method}</TableCell>
                    <TableCell>
                      <span className={cn("inline-block px-2 py-1 rounded-full text-xs font-medium", {
                        "bg-green-100 text-green-800": payment.status === "successful",
                        "bg-red-100 text-red-800": payment.status === "failed",
                        "bg-yellow-100 text-yellow-800": payment.status === "pending",
                        "bg-blue-100 text-blue-800": payment.status === "refunded"
                      })}>
                        {payment.status.charAt(0).toUpperCase() + payment.status.slice(1)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(payment.amount)}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                    {dateRange?.from && dateRange?.to 
                      ? "No payments found for the selected date range." 
                      : "No payments found."
                    }
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AdminLayout>
  );
};

export default Payments;
