# Smart Cashflow & End-of-Month Balance Forecaster

Dashboard analitik arus kas pribadi dan usaha kecil (*UMKM/freelancer*) berbasis **FastAPI + Pandas** dan **React + TypeScript + Recharts** untuk memantau kesehatan kas harian, mendeteksi lonjakan pengeluaran, dan memproyeksikan saldo akhir bulan dalam **IDR (Rupiah)**.

---

## Mengapa Proyek Ini Dibuat? (Manfaat Nyata)

Banyak individu dan pemilik usaha rajin mencatat pemasukan dan pengeluaran, tetapi tetap mengalami **defisit kas menjelang akhir bulan** karena pencatatan historis saja tidak menjawab pertanyaan krusial:

> *"Dengan pola pengeluaran harian saya saat ini ditambah tagihan rutin yang belum dibayar, berapa sisa uang saya di akhir bulan nanti?"*

**Manfaat utama aplikasi ini:**
- **Visibilitas Saldo Akhir Bulan:** Mengubah catatan transaksi mentah menjadi proyeksi saldo akhir bulan secara *real-time* lengkap dengan status kesehatan kas (`AMAN`, `KETAT`, atau `PERINGATAN DEFISIT`).
- **Kontrol Tagihan Rutin Tanpa Terlewat:** Memisahkan pengeluaran variabel harian dari kewajiban tetap bulanan (*sewa, internet, listrik, hosting*) sehingga proyeksi tidak bias.
- **Deteksi Dini Pembengkakan Biaya:** Memberi peringatan otomatis jika pengeluaran kategori tertentu bulan ini melonjak **> 30%** dibanding rata-rata 2 bulan sebelumnya.
- **Input Cepat & Impor Massal:** Mendukung pencatatan transaksi satuan maupun unggah mutasi rekening berformat `.csv`.

---

## Alur Kerja Sistem (*End-to-End Flow*)

```mermaid
flowchart LR
    A["Input Transaksi / Unggah CSV / Toggle Tagihan"] --> B["FastAPI REST API"]
    B --> C[("SQLite (cashflow.db)")]
    C --> D["Pandas Analytics Engine (analytics.py)"]
    D --> E["KPI & Status Kesehatan Kas"]
    D --> F["Grafik Aktual 30h + Proyeksi Akhir Bulan"]
    D --> G["Deteksi Lonjakan Kategori (>30%)"]
    E & F & G --> H["React Dashboard (Recharts + Tailwind CSS)"]
```

1. **Pencatatan & Pemasukan Data:** Pengguna menambahkan transaksi (`INCOME`/`EXPENSE`), mengunggah file CSV (`date, type, category, description, amount`), atau menandai tagihan rutin yang sudah/belum dibayar melalui dashboard React.
2. **Penyimpanan Terstruktur:** FastAPI memvalidasi input menggunakan Pydantic dan menyimpannya ke database SQLite (`transactions` dan `recurring_bills`).
3. **Pemrosesan Analitik Tanpa Bias:** Modul `analytics.py` menarik data dengan batas tanggal `tx_date <= reference_date` (hari ini) agar data masa depan tidak bocor ke perhitungan historis (*no future-data leakage*).
4. **Visualisasi Interaktif:** Frontend menampilkan 3 kartu KPI utama, grafik garis *Saldo Aktual vs. Proyeksi Akhir Bulan*, rincian pengeluaran per kategori, daftar tagihan rutin interaktif, serta peringatan lonjakan pengeluaran.

---

## Aspek Data Analitis & Metodologi

Proyek ini menekankan **analitik yang transparan, mudah diaudit, dan bebas bias temporal**:

### 1. Saldo Kas Saat Ini (*Current Cash Balance*)
$$\text{Current Balance} = \sum \text{Pemasukan} - \sum \text{Pengeluaran}$$
Dihitung hanya dari transaksi hingga tanggal berjalan (`tx_date <= today`).

### 2. Laju Pengeluaran Harian (*30-Day Daily Burn Rate*)
$$\text{Daily Burn Rate} = \frac{\text{Total Pengeluaran 30 Hari Terakhir}}{30}$$
Menggunakan jendela bergulir (*rolling window*) 30 hari kalender terakhir (`today - 29 hari` s.d. `today`) untuk menangkap kebiasaan belanja variabel terkini.

### 3. Proyeksi Linear Saldo Akhir Bulan (*End-of-Month Forecast*)
$$\text{Projected End Balance} = \text{Current Balance} - (\text{Daily Burn Rate} \times D_{\text{sisa}}) - B_{\text{belum dibayar}}$$
- $D_{\text{sisa}}$: sisa hari dalam bulan berjalan.
- $B_{\text{belum dibayar}}$: total tagihan rutin dengan `is_paid_this_month = False` dan `due_day >= hari ini`.

**Klasifikasi Status Kesehatan Kas:**
- **`AMAN` (`SAFE`)**: Proyeksi akhir bulan > 20% dari pemasukan bulanan.
- **`KETAT` (`TIGHT`)**: Proyeksi akhir bulan > Rp 0 tetapi $\le$ 20% dari pemasukan bulanan.
- **`PERINGATAN DEFISIT` (`DEFICIT WARNING`)**: Proyeksi akhir bulan $\le$ Rp 0.

*(Jika pemasukan bulan berjalan belum tercatat—misalnya pada awal bulan sebelum tanggal gajian—sistem otomatis menggunakan rata-rata pemasukan bulanan historis sebagai pembanding agar ambang batas status tidak terdistorsi menjadi 0).*

### 4. Deteksi Lonjakan Pengeluaran (*Spending Spike Detection*)
Pengeluaran tiap kategori pada bulan berjalan dibandingkan dengan rata-rata pengeluaran kategori yang sama pada **2 bulan penuh sebelumnya**. Kategori yang melebihi **+30%** dari rata-rata historis langsung ditandai pada panel peringatan.

### 5. Kontinuitas Kurva Aktual vs. Proyeksi
Pada grafik tren, titik hari ini (`today`) menghubungkan garis solid **Saldo Aktual** dan garis putus-putus **Proyeksi Saldo** secara mulus. Setiap hari ke depan mengurangi saldo sebesar `Daily Burn Rate` ditambah nominal tagihan rutin yang jatuh tempo tepat pada `due_day` tersebut, sehingga titik akhir grafik konsisten dengan angka `Projected End Balance`.

---

## Query SQL 

1. **Anti-Kebocoran Data Masa Depan (`backend/analytics.py`)**
   ```sql
   SELECT id, tx_date, type, category, description, amount
   FROM transactions
   WHERE tx_date <= ?
   ```
   Membatasi data hingga `today_iso` agar transaksi bertanggal masa depan tidak bocor ke perhitungan historis (*no future-data leakage*), sekaligus memanfaatkan index tanggal dan parameterisasi aman.

2. **Daftar Tagihan Rutin Kronologis (`backend/analytics.py`)**
   ```sql
   SELECT id, title, amount, due_day, is_paid_this_month
   FROM recurring_bills
   ORDER BY due_day ASC
   ```
   Menjadi sumber perhitungan $B_{\text{belum dibayar}}$ dan memetakan jatuh tempo tagihan secara berurutan pada kurva proyeksi harian.

3. **Pembaruan Status Lunas Tagihan (`backend/main.py`)**
   ```sql
   UPDATE recurring_bills
   SET is_paid_this_month = ?
   WHERE id = ?
   ```
   Mengeluarkan tagihan yang sudah dibayar dari pengurang *Projected End Balance* sehingga tidak terjadi penghitungan ganda (*double counting*).

4. **Impor Massal CSV Atomik (`backend/main.py`)**
   ```sql
   INSERT INTO transactions (tx_date, type, category, description, amount)
   VALUES (?, ?, ?, ?, ?)
   ```
   Dieksekusi melalui `executemany()` dalam satu transaksi database (`db_session()`), menjaga agar tidak ada data parsial masuk jika ada baris CSV yang gagal validasi.

5. **Indexing & Constraint Integritas (`backend/database.py`)**
   ```sql
   CREATE INDEX IF NOT EXISTS idx_transactions_date
       ON transactions (tx_date);
   ```
   Mempercepat query berbasis rentang tanggal, didampingi `CHECK` constraint (`type IN ('INCOME', 'EXPENSE')`, `amount >= 0`, `due_day BETWEEN 1 AND 31`) untuk menjaga kualitas data.

---

## Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| **Backend & API** | Python 3.10+, FastAPI, Uvicorn, Pydantic |
| **Data & Analitik** | Pandas, SQLite (`sqlite3`) |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS v4 |
| **Visualisasi & Ikon** | Recharts, Lucide React |

---

## Struktur Proyek

```text
smart-cashflow/
├── backend/
│   ├── main.py              # Routing FastAPI & validasi CSV/transaksi
│   ├── database.py          # Koneksi SQLite & inisialisasi tabel
│   ├── analytics.py         # Perhitungan burn rate, proyeksi, & spike detection
│   └── seed.py              # Generator 90 hari data transaksi & tagihan (IDR)
└── frontend/
    ├── vite.config.ts       # Konfigurasi Vite + Tailwind + proxy /api
    └── src/
        ├── App.tsx
        ├── api/client.ts    # Typed API client
        └── components/
            ├── SummaryCards.tsx       # 3 KPI Card + badge status kesehatan kas
            ├── BalanceTrendChart.tsx  # Grafik saldo aktual vs proyeksi (Recharts)
            ├── SpendingAlerts.tsx     # Peringatan lonjakan >30% & checklist tagihan
            └── TransactionForm.tsx    # Form tambah transaksi & unggah CSV
```

---

## Endpoint API Utama

- `GET /api/dashboard` — Mengembalikan KPI, data grafik harian (30 hari aktual + sisa hari proyeksi), rincian kategori, dan peringatan lonjakan pengeluaran.
- `GET /api/transactions` & `POST /api/transactions` — Melihat daftar transaksi terbaru dan menambah transaksi baru.
- `POST /api/transactions/upload-csv` — Impor massal transaksi dari file `.csv` (`date, type, category, description, amount`).
- `GET /api/bills` & `PATCH /api/bills/{id}/toggle-paid` — Mengelola daftar tagihan rutin dan mengubah status lunas bulan ini.

---

## Cara Menjalankan Secara Lokal

### 1. Menjalankan Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\activate
pip install fastapi uvicorn pandas python-multipart
python seed.py --reset
uvicorn main:app --reload --port 8000
```
*Opsional — jalankan self-check logika analitik:*
```powershell
python analytics.py
```

### 2. Menjalankan Frontend (React + Vite)
Buka terminal baru:
```powershell
cd frontend
npm install
npm run dev
```
Buka browser ke `http://localhost:5173`.
