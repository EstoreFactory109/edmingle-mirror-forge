
export interface PaymentTransaction {
  id: string;
  user_id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'completed' | 'failed' | 'refunded';
  payment_method: string;
  transaction_id: string;
  payment_date: string;
  created_at: string;
}

export interface PaymentSettlement {
  id: string;
  transaction_id: string;
  amount: number;
  fees: number;
  net_amount: number;
  status: 'pending' | 'completed' | 'failed';
  settlement_date: string;
  created_at: string;
}

export interface FeeDetail {
  id: string;
  user_id: string;
  course_id: string;
  batch_id: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  due_date: string;
  status: 'paid' | 'partially_paid' | 'unpaid' | 'overdue';
  created_at: string;
}

export interface PromoCode {
  id: string;
  code: string;
  discount_percentage: number;
  max_discount: number | null;
  type: 'single_use' | 'multiple_use';
  start_date: string;
  end_date: string;
  status: 'active' | 'inactive' | 'expired';
  usage_count: number;
  max_usage: number | null;
  created_at: string;
}
