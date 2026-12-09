import { useState, type ChangeEvent, type FormEvent } from 'react';
import { PlusCircle, Upload } from 'lucide-react';
import { api } from '../api/client';

interface Props {
  onSuccess: () => void;
}

const CATEGORIES = ['Makanan', 'Transportasi', 'Utilitas', 'Software', 'Kantor', 'Gaji', 'Penjualan', 'Lainnya'];

export function TransactionForm({ onSuccess }: Props) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [txDate, setTxDate] = useState(todayIso);
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [category, setCategory] = useState('Makanan');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      setError('Masukkan nominal rupiah yang valid (> 0).');
      return;
    }

    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await api.createTransaction({
        tx_date: txDate,
        type,
        category,
        description,
        amount: numericAmount,
      });
      setAmount('');
      setDescription('');
      setFeedback('Transaksi berhasil ditambahkan.');
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCsvUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.uploadCsv(file);
      setFeedback(`Berhasil mengimpor ${res.inserted} transaksi dari CSV.`);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah file CSV.');
    } finally {
      setSubmitting(false);
      e.target.value = '';
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-900">Tambah Transaksi Cepat</h2>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
          <Upload className="h-3.5 w-3.5" />
          Unggah CSV
          <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
        </label>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
        <input
          type="date"
          value={txDate}
          onChange={(e) => setTxDate(e.target.value)}
          required
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />

        <select
          value={type}
          onChange={(e) => setType(e.target.value as 'EXPENSE' | 'INCOME')}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="EXPENSE">Pengeluaran</option>
          <option value="INCOME">Pemasukan</option>
        </select>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <input
          type="text"
          placeholder="Keterangan"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none sm:col-span-2"
        />

        <div className="flex gap-2">
          <input
            type="number"
            step="100"
            min="1"
            placeholder="Nominal (Rp)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <PlusCircle className="h-4 w-4" />
            Tambah
          </button>
        </div>
      </form>

      {feedback && <p className="mt-2 text-xs font-medium text-emerald-700">{feedback}</p>}
      {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
}
