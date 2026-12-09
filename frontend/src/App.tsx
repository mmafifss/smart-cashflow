import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, TrendingUp } from 'lucide-react';
import { api, type DashboardData, type RecurringBill, type Transaction } from './api/client';
import { BalanceTrendChart } from './components/BalanceTrendChart';
import { SpendingAlerts } from './components/SpendingAlerts';
import { SummaryCards } from './components/SummaryCards';
import { TransactionForm } from './components/TransactionForm';

const fmtIDR = (n: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);

export function App() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [dashData, txData, billsData] = await Promise.all([
        api.getDashboard(),
        api.getTransactions(),
        api.getBills(),
      ]);
      setDashboard(dashData);
      setTransactions(txData);
      setBills(billsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleToggleBill(id: number) {
    try {
      await api.toggleBillPaid(id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status tagihan.');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Smart Cashflow Forecaster
              </h1>
              <p className="text-xs text-slate-500">
                Proyeksi Saldo Akhir Bulan &amp; Pemantau Pengeluaran Harian
                {dashboard ? ` · Per ${dashboard.as_of_date}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading || !dashboard ? (
          <div className="py-16 text-center text-sm text-slate-500">Memuat analitik arus kas...</div>
        ) : (
          <>
            <SummaryCards kpis={dashboard.kpis} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <BalanceTrendChart data={dashboard.chart_data} />

                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h2 className="mb-3 text-base font-semibold text-slate-900">
                    Rincian Pengeluaran Bulan Ini
                  </h2>
                  {dashboard.category_breakdown.length === 0 ? (
                    <p className="text-sm text-slate-500">Belum ada pengeluaran tercatat bulan ini.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {dashboard.category_breakdown.map((item) => (
                        <div
                          key={item.category}
                          className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                        >
                          <p className="text-xs font-medium text-slate-500">{item.category}</p>
                          <p className="mt-0.5 text-base font-semibold text-slate-900">
                            {fmtIDR(item.amount)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <SpendingAlerts
                  alerts={dashboard.spending_alerts}
                  bills={bills}
                  onToggleBill={handleToggleBill}
                />
              </div>
            </div>

            <TransactionForm onSuccess={loadAll} />

            <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-base font-semibold text-slate-900">Transaksi Terbaru</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Tanggal</th>
                      <th className="px-5 py-3">Kategori</th>
                      <th className="px-5 py-3">Keterangan</th>
                      <th className="px-5 py-3">Tipe</th>
                      <th className="px-5 py-3 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.slice(0, 20).map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-5 py-3 text-slate-600">{tx.tx_date}</td>
                        <td className="px-5 py-3 font-medium text-slate-800">{tx.category}</td>
                        <td className="px-5 py-3 text-slate-600">{tx.description || '-'}</td>
                        <td className="px-5 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              tx.type === 'INCOME'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {tx.type === 'INCOME' ? 'PEMASUKAN' : 'PENGELUARAN'}
                          </span>
                        </td>
                        <td
                          className={`whitespace-nowrap px-5 py-3 text-right font-semibold ${
                            tx.type === 'INCOME' ? 'text-emerald-600' : 'text-slate-900'
                          }`}
                        >
                          {tx.type === 'INCOME' ? '+' : '-'}
                          {fmtIDR(tx.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default App;
