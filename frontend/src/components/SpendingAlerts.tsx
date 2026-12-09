import { AlertTriangle, CheckCircle2, Circle, Receipt } from 'lucide-react';
import type { RecurringBill, SpendingAlert } from '../api/client';

interface Props {
  alerts: SpendingAlert[];
  bills: RecurringBill[];
  onToggleBill: (id: number) => void;
}

const fmtIDR = (n: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);

export function SpendingAlerts({ alerts, bills, onToggleBill }: Props) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <h2 className="text-base font-semibold text-slate-900">Peringatan Lonjakan Pengeluaran</h2>
        </div>

        {alerts.length === 0 ? (
          <p className="text-sm text-slate-500">
            Tidak ada kategori yang melebihi 30% dari rata-rata 2 bulan terakhir.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {alerts.map((a) => (
              <li
                key={a.category}
                className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-amber-950">{a.category}</span>
                  <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-semibold text-amber-900">
                    +{a.pct_increase}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-amber-800">
                  {fmtIDR(a.current_spend)} bulan ini vs rata-rata {fmtIDR(a.historical_avg)} (2 bln)
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <Receipt className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">Tagihan Rutin Bulan Ini</h2>
        </div>

        <ul className="divide-y divide-slate-100">
          {bills.map((bill) => (
            <li key={bill.id} className="flex items-center justify-between py-2.5">
              <button
                type="button"
                onClick={() => onToggleBill(bill.id)}
                className="flex items-center gap-2.5 text-left transition hover:opacity-80"
              >
                {bill.is_paid_this_month ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                )}
                <div>
                  <p
                    className={`text-sm font-medium ${
                      bill.is_paid_this_month ? 'text-slate-400 line-through' : 'text-slate-800'
                    }`}
                  >
                    {bill.title}
                  </p>
                  <p className="text-xs text-slate-500">Jatuh tempo tanggal {bill.due_day}</p>
                </div>
              </button>
              <span
                className={`text-sm font-semibold ${
                  bill.is_paid_this_month ? 'text-slate-400' : 'text-slate-900'
                }`}
              >
                {fmtIDR(bill.amount)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
