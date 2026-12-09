export interface DashboardKPIs {
  current_balance: number;
  daily_burn_rate: number;
  projected_end_balance: number;
  status: 'SAFE' | 'TIGHT' | 'DEFICIT WARNING';
  monthly_income: number;
  remaining_days: number;
  unpaid_upcoming_bills: number;
}

export interface ChartPoint {
  date: string;
  actual_balance: number | null;
  projected_balance: number | null;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
}

export interface SpendingAlert {
  category: string;
  current_spend: number;
  historical_avg: number;
  pct_increase: number;
}

export interface DashboardData {
  as_of_date: string;
  kpis: DashboardKPIs;
  chart_data: ChartPoint[];
  category_breakdown: CategoryBreakdownItem[];
  spending_alerts: SpendingAlert[];
}

export interface Transaction {
  id: number;
  tx_date: string;
  type: 'INCOME' | 'EXPENSE';
  category: string;
  description: string;
  amount: number;
}

export interface RecurringBill {
  id: number;
  title: string;
  amount: number;
  due_day: number;
  is_paid_this_month: boolean;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Request failed');
  }
  return res.json();
}

export const api = {
  getDashboard: () => request<DashboardData>('/api/dashboard'),
  getTransactions: () => request<Transaction[]>('/api/transactions'),
  createTransaction: (payload: Omit<Transaction, 'id'>) =>
    request<Transaction>('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  uploadCsv: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ inserted: number }>('/api/transactions/upload-csv', {
      method: 'POST',
      body: form,
    });
  },
  getBills: () => request<RecurringBill[]>('/api/bills'),
  toggleBillPaid: (id: number) =>
    request<RecurringBill>(`/api/bills/${id}/toggle-paid`, { method: 'PATCH' }),
};
