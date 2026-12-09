import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartPoint } from '../api/client';

interface Props {
  data: ChartPoint[];
}

const fmtShortDate = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};

const fmtIDR = (v: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(v);

const fmtAxis = (v: number) => {
  if (Math.abs(v) >= 1_000_000) return `Rp ${(v / 1_000_000).toFixed(1)}jt`;
  if (Math.abs(v) >= 1_000) return `Rp ${(v / 1_000).toFixed(0)}rb`;
  return `Rp ${v}`;
};

export function BalanceTrendChart({ data }: Props) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Saldo Aktual vs. Proyeksi Akhir Bulan
          </h2>
          <p className="text-xs text-slate-500">
            Saldo kas aktual 30 hari terakhir dan proyeksi linear hingga akhir bulan
          </p>
        </div>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="date"
              tickFormatter={fmtShortDate}
              tick={{ fontSize: 12, fill: '#64748b' }}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={fmtAxis}
              tick={{ fontSize: 12, fill: '#64748b' }}
              width={78}
            />
            <Tooltip
              formatter={(value: unknown, name: unknown) => [
                typeof value === 'number' ? fmtIDR(value) : '-',
                String(name),
              ]}
              labelFormatter={(label) => `Tanggal: ${label}`}
            />
            <Legend />
            <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="2 2" />
            <Line
              type="monotone"
              dataKey="actual_balance"
              name="Saldo Aktual"
              stroke="#4f46e5"
              strokeWidth={2.5}
              dot={false}
              connectNulls={false}
            />
            <Line
              type="monotone"
              dataKey="projected_balance"
              name="Proyeksi Saldo"
              stroke="#0ea5e9"
              strokeWidth={2.5}
              strokeDasharray="6 4"
              dot={false}
              connectNulls={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
