import { ArrowDownRight, CalendarClock, ShieldAlert, ShieldCheck, Wallet } from 'lucide-react';
import type { DashboardKPIs } from '../api/client';

interface Props {
  kpis: DashboardKPIs;
}

const fmtIDR = (n: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);

const statusStyle: Record<DashboardKPIs['status'], string> = {
  SAFE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  TIGHT: 'bg-amber-100 text-amber-800 border-amber-200',
  'DEFICIT WARNING': 'bg-rose-100 text-rose-800 border-rose-200',
};

const statusLabel: Record<DashboardKPIs['status'], string> = {
  SAFE: 'AMAN',
  TIGHT: 'KETAT',
  'DEFICIT WARNING': 'PERINGATAN DEFISIT',
};

export function SummaryCards({ kpis }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-slate-500">Saldo Kas Saat Ini</span>
          <Wallet className="h-5 w-5 text-indigo-600" />
        </div>
        <p className="mt-2 text-2xl font-bold text-slate-900">
          {fmtIDR(kpis.current_balance)}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Pemasukan bulan ini: {fmtIDR(kpis.monthly_income)}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-slate-500">Proyeksi Saldo Akhir Bulan</span>
          {kpis.status === 'SAFE' ? (
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          ) : (
            <ShieldAlert className="h-5 w-5 text-rose-600" />
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
          <p className="text-2xl font-bold text-slate-900">
            {fmtIDR(kpis.projected_end_balance)}
          </p>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusStyle[kpis.status]}`}
          >
            {statusLabel[kpis.status]}
          </span>
        </div>
        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
          <CalendarClock className="h-3.5 w-3.5" />
          Sisa {kpis.remaining_days} hari · Tagihan belum dibayar {fmtIDR(kpis.unpaid_upcoming_bills)}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-slate-500">Rata-rata Pengeluaran Harian (30h)</span>
          <ArrowDownRight className="h-5 w-5 text-amber-600" />
        </div>
        <p className="mt-2 text-2xl font-bold text-slate-900">
          {fmtIDR(kpis.daily_burn_rate)}
          <span className="text-sm font-normal text-slate-500"> / hari</span>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Estimasi sisa pengeluaran variabel: {fmtIDR(kpis.daily_burn_rate * kpis.remaining_days)}
        </p>
      </div>
    </div>
  );
}
