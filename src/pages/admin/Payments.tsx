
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

        // Fetch payments with proper relationship hints
        const { data, error } = await supabase
          .from('payments')
          .select(`
            *,
            enrollment:enrollment_id (
              student:student_id (
                first_name, 
                last_name
              ),
              batch:batch_id (
                title,
                course:course_id (
                  title
                )
              ),
              pricing_plan:pricing_plan_id (
                name,
                price
              )
            )
          `)
          .order('created_at', { ascending: false });

        if (error) {
          console.error("Error fetching payments:", error);
          setError(error.message);
          return;
        }

        if (!data || data.length === 0) {
          setPayments([]);
          return;
        }

        // Format the data to match the Payment interface
        const formattedPayments = data.map(payment => ({
          id: payment.id,
          amount: payment.amount,
          status: payment.status,
          payment_method: payment.payment_method,
          date: new Date(payment.created_at).toLocaleDateString(),
          student_name: payment.enrollment?.student ? 
            `${payment.enrollment.student.first_name} ${payment.enrollment.student.last_name}` : 
            'Unknown',
          course_name: payment.enrollment?.batch?.course?.title || 'Unknown',
          razorpay_payment_id: payment.razorpay_payment_id || '',
          razorpay_order_id: payment.razorpay_order_id || '',
          batch_title: payment.enrollment?.batch?.title || 'Unknown',
          plan_name: payment.enrollment?.pricing_plan?.name || 'Unknown',
          plan_price: payment.enrollment?.pricing_plan?.price || 0
        }));

        setPayments(formattedPayments);
      } catch (error) {
        console.error("Error in fetchPayments:", error);
        setError('An unexpected error occurred');
      } finally {
        setLoading(false);
      }
    };

    fetchPayments();
  }, []);

  const columns = [
    {
      header: "Student",
      accessorKey: "student_name",
    },
    {
      header: "Course",
      accessorKey: "course_name",
    },
    {
      header: "Batch",
      accessorKey: "batch_title",
    },
    {
      header: "Plan",
      accessorKey: "plan_name",
    },
    {
      header: "Amount",
      accessorKey: "amount",
      cell: (row: any) => `₹${row.getValue()}`,
    },
    {
      header: "Status",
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
      header: "Payment Method",
      accessorKey: "payment_method",
    },
    {
      header: "Date",
      accessorKey: "date",
    },
    {
      header: "Payment ID",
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
