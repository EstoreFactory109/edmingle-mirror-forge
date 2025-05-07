import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import {
  BarChart,
  Calendar,
  ChevronDown,
  Download,
  DollarSign,
  Filter,
  Search,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { format } from "date-fns";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

// Import Recharts components
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart as RechartsBarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";

interface Payment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  payment_method: string;
  created_at: string;
  updated_at: string;
  student_name: string;
  student_email: string;
  course_title: string;
}

const Payments = () => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [dateRange, setDateRange] = useState<{
    from: Date | undefined;
    to: Date | undefined;
  }>({
    from: undefined,
    to: undefined,
  });
  const [filter, setFilter] = useState({
    status: "all",
    paymentMethod: "all",
  });
  
  // Statistics
  const [stats, setStats] = useState({
    totalRevenue: 0,
    paidPayments: 0,
    pendingPayments: 0,
    failedPayments: 0,
    averagePaymentAmount: 0,
  });
  
  // Chart data
  const [monthlySales, setMonthlySales] = useState<any[]>([]);
  const [paymentMethodData, setPaymentMethodData] = useState<any[]>([]);
  
  useEffect(() => {
    fetchPayments();
  }, []);
  
  const fetchPayments = async () => {
    try {
      setLoading(true);
      
      // This is a mock implementation - in a real app, you would fetch from Supabase
      // and join the necessary tables to get the complete data
      
      // In a real implementation, you'd use something like:
      // const { data, error } = await supabase
      //   .from('payments')
      //   .select(`
      //     *,
      //     enrollment:enrollments (
      //       student:student_id (first_name, last_name, email),
      //       batch:batch_id (course:course_id (title))
      //     )
      //   `)
      //   .order('created_at', { ascending: false });
      
      // Mock data for payments
      const mockPayments: Payment[] = [
        {
          id: "pay_123456",
          amount: 9999,
          currency: "INR",
          status: "successful",
          payment_method: "card",
          created_at: "2025-05-05T10:30:00Z",
          updated_at: "2025-05-05T10:35:00Z",
          student_name: "Priya Sharma",
          student_email: "priya.sharma@example.com",
          course_title: "Prenatal Yoga Fundamentals"
        },
        {
          id: "pay_123457",
          amount: 14999,
          currency: "INR",
          status: "successful",
          payment_method: "upi",
          created_at: "2025-05-04T14:20:00Z",
          updated_at: "2025-05-04T14:25:00Z",
          student_name: "Arjun Patel",
          student_email: "arjun.patel@example.com",
          course_title: "Childbirth Preparation"
        },
        {
          id: "pay_123458",
          amount: 7999,
          currency: "INR",
          status: "pending",
          payment_method: "netbanking",
          created_at: "2025-05-04T09:15:00Z",
          updated_at: "2025-05-04T09:15:00Z",
          student_name: "Neha Gupta",
          student_email: "neha.gupta@example.com",
          course_title: "Postnatal Recovery"
        },
        {
          id: "pay_123459",
          amount: 12999,
          currency: "INR",
          status: "successful",
          payment_method: "card",
          created_at: "2025-05-03T16:45:00Z",
          updated_at: "2025-05-03T16:50:00Z",
          student_name: "Rahul Verma",
          student_email: "rahul.verma@example.com",
          course_title: "Nutrition During Pregnancy"
        },
        {
          id: "pay_123460",
          amount: 8999,
          currency: "INR",
          status: "failed",
          payment_method: "card",
          created_at: "2025-05-03T11:10:00Z",
          updated_at: "2025-05-03T11:15:00Z",
          student_name: "Sneha Reddy",
          student_email: "sneha.reddy@example.com",
          course_title: "Baby Care Essentials"
        },
        {
          id: "pay_123461",
          amount: 11999,
          currency: "INR",
          status: "successful",
          payment_method: "wallet",
          created_at: "2025-05-02T13:30:00Z",
          updated_at: "2025-05-02T13:35:00Z",
          student_name: "Vikram Singh",
          student_email: "vikram.singh@example.com",
          course_title: "Prenatal Yoga Fundamentals"
        },
        {
          id: "pay_123462",
          amount: 9999,
          currency: "INR",
          status: "successful",
          payment_method: "upi",
          created_at: "2025-04-28T15:20:00Z",
          updated_at: "2025-04-28T15:25:00Z",
          student_name: "Ananya Desai",
          student_email: "ananya.desai@example.com",
          course_title: "Childbirth Preparation"
        },
        {
          id: "pay_123463",
          amount: 14999,
          currency: "INR",
          status: "successful",
          payment_method: "netbanking",
          created_at: "2025-04-25T10:05:00Z",
          updated_at: "2025-04-25T10:10:00Z",
          student_name: "Karan Malhotra",
          student_email: "karan.malhotra@example.com",
          course_title: "Postnatal Recovery"
        },
        {
          id: "pay_123464",
          amount: 7999,
          currency: "INR",
          status: "pending",
          payment_method: "card",
          created_at: "2025-04-22T09:40:00Z",
          updated_at: "2025-04-22T09:40:00Z",
          student_name: "Meera Joshi",
          student_email: "meera.joshi@example.com",
          course_title: "Baby Care Essentials"
        },
        {
          id: "pay_123465",
          amount: 12999,
          currency: "INR",
          status: "failed",
          payment_method: "upi",
          created_at: "2025-04-20T14:15:00Z",
          updated_at: "2025-04-20T14:20:00Z",
          student_name: "Raj Kumar",
          student_email: "raj.kumar@example.com",
          course_title: "Nutrition During Pregnancy"
        }
      ];
      
      setPayments(mockPayments);
      
      // Calculate statistics
      const totalRevenue = mockPayments
        .filter(p => p.status === "successful")
        .reduce((sum, payment) => sum + payment.amount, 0);
      
      const paidPayments = mockPayments.filter(p => p.status === "successful").length;
      const pendingPayments = mockPayments.filter(p => p.status === "pending").length;
      const failedPayments = mockPayments.filter(p => p.status === "failed").length;
      
      const averagePaymentAmount = paidPayments > 0 
        ? totalRevenue / paidPayments 
        : 0;
      
      setStats({
        totalRevenue,
        paidPayments,
        pendingPayments,
        failedPayments,
        averagePaymentAmount
      });
      
      // Generate monthly sales data for chart
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const monthlySalesData = months.map((month, index) => {
        // Generate random data for demonstration
        return {
          name: month,
          revenue: Math.floor(Math.random() * 100000) + 50000,
          transactions: Math.floor(Math.random() * 20) + 5
        };
      });
      
      setMonthlySales(monthlySalesData);
      
      // Payment method distribution
      const paymentMethodCounts: Record<string, number> = {};
      mockPayments.forEach(payment => {
        if (paymentMethodCounts[payment.payment_method]) {
          paymentMethodCounts[payment.payment_method]++;
        } else {
          paymentMethodCounts[payment.payment_method] = 1;
        }
      });
      
      const paymentMethodChartData = Object.entries(paymentMethodCounts).map(([name, value]) => ({
        name,
        value
      }));
      
      setPaymentMethodData(paymentMethodChartData);
      
    } catch (error) {
      console.error("Error fetching payments:", error);
      toast.error("Error loading payment data");
    } finally {
      setLoading(false);
    }
  };
  
  // Filter payments based on search term, date range, and filters
  const filteredPayments = payments.filter(payment => {
    // Search term filter
    const searchLower = searchTerm.toLowerCase();
    const matchesSearch = searchTerm === "" || 
      payment.student_name.toLowerCase().includes(searchLower) ||
      payment.student_email.toLowerCase().includes(searchLower) ||
      payment.course_title.toLowerCase().includes(searchLower) ||
      payment.id.toLowerCase().includes(searchLower);
    
    // Status filter
    const matchesStatus = filter.status === "all" || payment.status === filter.status;
    
    // Payment method filter
    const matchesPaymentMethod = filter.paymentMethod === "all" || payment.payment_method === filter.paymentMethod;
    
    // Date range filter
    let matchesDateRange = true;
    if (dateRange.from) {
      const paymentDate = new Date(payment.created_at);
      const fromDate = new Date(dateRange.from);
      fromDate.setHours(0, 0, 0, 0);
      
      if (dateRange.to) {
        const toDate = new Date(dateRange.to);
        toDate.setHours(23, 59, 59, 999);
        matchesDateRange = paymentDate >= fromDate && paymentDate <= toDate;
      } else {
        matchesDateRange = paymentDate >= fromDate;
      }
    }
    
    return matchesSearch && matchesStatus && matchesPaymentMethod && matchesDateRange;
  });
  
  // Format currency
  const formatCurrency = (amount: number, currency: string = "INR") => {
    const formatter = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 0
    });
    return formatter.format(amount);
  };
  
  // Format date
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return format(date, "PPP p"); // e.g., "May 5, 2025, 4:30 PM"
  };
  
  // Colors for the pie chart
  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];
  
  // Updated DateRange handling with proper typing
  const handleDateRangeChange = (range: { from: Date | undefined; to: Date | undefined }) => {
    setDateRange(range);
  };
  
  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sales Dashboard</h1>
          <p className="text-sm text-gray-500">
            Monitor revenue, payments, and sales performance
          </p>
        </div>
        
        {/* Statistics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Revenue
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(stats.totalRevenue)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                +12% from last month
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Successful Payments
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.paidPayments}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {((stats.paidPayments / (stats.paidPayments + stats.pendingPayments + stats.failedPayments)) * 100).toFixed(1)}% of total
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Average Payment
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(stats.averagePaymentAmount)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Per successful transaction
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Pending Payments
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.pendingPayments}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.failedPayments} failed transactions
              </p>
            </CardContent>
          </Card>
        </div>
        
        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Revenue Trend Chart */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Revenue Trend</CardTitle>
              <CardDescription>Monthly revenue and transactions</CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={monthlySales}
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis yAxisId="left" />
                    <YAxis yAxisId="right" orientation="right" />
                    <Tooltip formatter={(value) => formatCurrency(value as number)} />
                    <Legend />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="revenue"
                      stroke="#8884d8"
                      name="Revenue (₹)"
                      activeDot={{ r: 8 }}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="transactions"
                      stroke="#82ca9d"
                      name="Transactions"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
          
          {/* Payment Methods Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Payment Methods</CardTitle>
              <CardDescription>Distribution by payment type</CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentMethodData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {paymentMethodData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => `${value} payments`} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
        
        {/* Payments Table Section */}
        <Card>
          <CardHeader>
            <CardTitle>Payment Transactions</CardTitle>
            <CardDescription>
              View and manage all payment transactions
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Search and Filters */}
            <div className="flex flex-col md:flex-row justify-between mb-6 gap-4">
              <div className="flex flex-col md:flex-row gap-4 flex-1">
                {/* Search */}
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                  <Input 
                    placeholder="Search by name, email, or transaction ID..." 
                    className="pl-9" 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                
                {/* Date Filter */}
                <div>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full md:w-auto gap-1">
                        <Calendar className="h-4 w-4 opacity-50" />
                        <span>
                          {dateRange.from ? (
                            dateRange.to ? (
                              <>
                                {format(dateRange.from, "LLL dd")} -{" "}
                                {format(dateRange.to, "LLL dd, y")}
                              </>
                            ) : (
                              format(dateRange.from, "LLL dd, y")
                            )
                          ) : (
                            "Date Range"
                          )}
                        </span>
                        <ChevronDown className="h-4 w-4 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <CalendarComponent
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
                          onClick={() => setDateRange({ from: undefined, to: undefined })}
                        >
                          Clear
                        </Button>
                        <Button 
                          size="sm"
                          onClick={() => document.body.click()} // Close the popover
                        >
                          Apply
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
                
                {/* Status Filter */}
                <div>
                  <Select 
                    value={filter.status}
                    onValueChange={(value) => setFilter({...filter, status: value})}
                  >
                    <SelectTrigger className="w-full md:w-[180px]">
                      <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="successful">Successful</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="failed">Failed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {/* Payment Method Filter */}
                <div>
                  <Select 
                    value={filter.paymentMethod}
                    onValueChange={(value) => setFilter({...filter, paymentMethod: value})}
                  >
                    <SelectTrigger className="w-full md:w-[180px]">
                      <SelectValue placeholder="Payment method" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Methods</SelectItem>
                      <SelectItem value="card">Card</SelectItem>
                      <SelectItem value="upi">UPI</SelectItem>
                      <SelectItem value="netbanking">Netbanking</SelectItem>
                      <SelectItem value="wallet">Wallet</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              {/* Export Button */}
              <Button variant="outline" className="gap-2">
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
            </div>
            
            {/* Payments Table */}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Transaction ID</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Payment Method</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8">
                        Loading payments...
                      </TableCell>
                    </TableRow>
                  ) : filteredPayments.length > 0 ? (
                    filteredPayments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell className="font-medium">
                          {payment.id}
                        </TableCell>
                        <TableCell>
                          <div>
                            <div className="font-medium">{payment.student_name}</div>
                            <div className="text-xs text-gray-500">{payment.student_email}</div>
                          </div>
                        </TableCell>
                        <TableCell>{payment.course_title}</TableCell>
                        <TableCell>{formatCurrency(payment.amount, payment.currency)}</TableCell>
                        <TableCell>{formatDate(payment.created_at)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {payment.payment_method}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant={
                              payment.status === "successful" ? "outline" : 
                              payment.status === "pending" ? "secondary" : 
                              "destructive"
                            }
                          >
                            {payment.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                        No payment transactions found that match your criteria.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            
            {/* Pagination */}
            <div className="mt-6 flex items-center justify-between">
              <p className="text-sm text-gray-500">
                Showing <strong>{filteredPayments.length}</strong> of <strong>{payments.length}</strong> payments
              </p>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" disabled>
                  Previous
                </Button>
                <Button variant="outline" size="sm" className="bg-gray-100">
                  1
                </Button>
                <Button variant="outline" size="sm">
                  2
                </Button>
                <Button variant="outline" size="sm">
                  Next
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
};

export default Payments;
