
import React, { useState, useEffect } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataGrid } from "@/components/ui/data-grid";
import { Badge } from "@/components/ui/badge";
import { DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Payment {
  id: string;
  amount: number;
  status: string;
  payment_method: string;
  date: string;
  student_name: string;
  course_name: string;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  batch_title?: string;
  plan_name?: string;
  plan_price?: number;
}

const Payments = () => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchPayments = async () => {
      try {
        setLoading(true);
        setError(null);

        // Get basic payment data
        const { data: paymentData, error: paymentError } = await supabase
          .from('payments')
          .select(`
            id,
            amount,
            status,
            payment_method,
            created_at,
            razorpay_payment_id,
            razorpay_order_id,
            student_id,
            enrollment_id
          `)
          .order('created_at', { ascending: false });

        if (paymentError) {
          console.error("Error fetching payments:", paymentError);
          setError(paymentError.message);
          return;
        }

        if (!paymentData || paymentData.length === 0) {
          setPayments([]);
          return;
        }

        // Get additional related data in separate queries for better reliability
        const payments: Payment[] = [];

        for (const payment of paymentData) {
          let studentName = 'Unknown';
          let courseName = 'Unknown';
          let batchTitle = 'Unknown';
          let planName = 'Unknown';
          let planPrice = 0;
          
          // Get student details
          if (payment.student_id) {
            const { data: studentData } = await supabase
              .from('profiles')
              .select('first_name, last_name')
              .eq('id', payment.student_id)
              .single();
            
            if (studentData) {
              studentName = `${studentData.first_name} ${studentData.last_name}`;
            }
          }

          // Get enrollment details to access batch and pricing plan
          if (payment.enrollment_id) {
            const { data: enrollmentData } = await supabase
              .from('enrollments')
              .select(`
                batch_id,
                pricing_plan_id
              `)
              .eq('id', payment.enrollment_id)
              .single();
            
            if (enrollmentData) {
              // Get batch and course details
              if (enrollmentData.batch_id) {
                const { data: batchData } = await supabase
                  .from('batches')
                  .select(`
                    title, 
                    courses:course_id (title)
                  `)
                  .eq('id', enrollmentData.batch_id)
                  .single();
                
                if (batchData) {
                  batchTitle = batchData.title;
                  if (batchData.courses) {
                    courseName = batchData.courses.title;
                  }
                }
              }

              // Get pricing plan details
              if (enrollmentData.pricing_plan_id) {
                const { data: planData } = await supabase
                  .from('pricing_plans')
                  .select('name, price')
                  .eq('id', enrollmentData.pricing_plan_id)
                  .single();
                
                if (planData) {
                  planName = planData.name;
                  planPrice = planData.price;
                }
              }
            }
          }

          // Format the payment object
          payments.push({
            id: payment.id,
            amount: payment.amount,
            status: payment.status,
            payment_method: payment.payment_method,
            date: new Date(payment.created_at).toLocaleDateString(),
            student_name: studentName,
            course_name: courseName,
            razorpay_payment_id: payment.razorpay_payment_id || '',
            razorpay_order_id: payment.razorpay_order_id || '',
            batch_title: batchTitle,
            plan_name: planName,
            plan_price: planPrice
          });
        }

        setPayments(payments);
      } catch (error) {
        console.error("Error in fetchPayments:", error);
        setError('An unexpected error occurred');
      } finally {
        setLoading(false);
      }
    };

    fetchPayments();
  }, []);

  // Define columns properly for the DataGrid component
  const columns = [
    {
      field: "student_name",
      headerName: "Student",
      accessorKey: "student_name",
    },
    {
      field: "course_name",
      headerName: "Course",
      accessorKey: "course_name",
    },
    {
      field: "batch_title",
      headerName: "Batch",
      accessorKey: "batch_title",
    },
    {
      field: "plan_name",
      headerName: "Plan",
      accessorKey: "plan_name",
    },
    {
      field: "amount",
      headerName: "Amount",
      accessorKey: "amount",
      cell: (row: any) => `₹${row.getValue()}`,
    },
    {
      field: "status",
      headerName: "Status",
      accessorKey: "status",
      cell: (row: any) => {
        const status = row.getValue();
        let color = 'bg-gray-500';
        
        if (status === 'completed' || status === 'successful') {
          color = 'bg-green-500';
        } else if (status === 'failed' || status === 'error') {
          color = 'bg-red-500';
        } else if (status === 'pending') {
          color = 'bg-yellow-500';
        }
        
        return <Badge className={color}>{status}</Badge>;
      },
    },
    {
      field: "payment_method",
      headerName: "Payment Method",
      accessorKey: "payment_method",
    },
    {
      field: "date",
      headerName: "Date",
      accessorKey: "date",
    },
    {
      field: "razorpay_payment_id",
      headerName: "Payment ID",
      accessorKey: "razorpay_payment_id",
      cell: (row: any) => {
        const id = row.getValue() || 'N/A';
        return <span className="text-xs font-mono">{id}</span>;
      },
    },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Payments</h1>
          <p className="text-sm text-gray-500">
            Manage and track all payment transactions
          </p>
        </div>
        <Button className="flex items-center gap-2">
          <DownloadIcon className="h-4 w-4" />
          Export
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Payment Transactions</CardTitle>
          <CardDescription>
            View and manage all payment transactions across all courses
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error ? (
            <div className="text-center p-4 text-red-500">{error}</div>
          ) : loading ? (
            <div className="text-center p-4">Loading payments...</div>
          ) : payments.length === 0 ? (
            <div className="text-center p-4">No payment transactions found</div>
          ) : (
            <DataGrid columns={columns} data={payments} />
          )}
        </CardContent>
      </Card>
    </div>
  );
};

// Wrap the component with the AdminLayout
const PaymentsPage = () => {
  return (
    <AdminLayout>
      <Payments />
    </AdminLayout>
  );
};

export default PaymentsPage;
