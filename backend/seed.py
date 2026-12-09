import random
from datetime import date, timedelta

from database import db_session, init_db


def _month_start(d: date, months_ago: int = 0) -> date:
    year = d.year
    month = d.month - months_ago
    while month <= 0:
        month += 12
        year -= 1
    return date(year, month, 1)


def seed_data(reset: bool = False, reference_date: date | None = None) -> None:
    """Seed ~90 days of realistic IDR cashflow transactions and recurring bills.

    All generated transactions are <= reference_date to avoid future leakage.
    """
    init_db()
    today = reference_date or date.today()
    rng = random.Random(42)

    with db_session() as conn:
        if reset:
            conn.execute("DELETE FROM transactions")
            conn.execute("DELETE FROM recurring_bills")

        existing_tx = conn.execute("SELECT COUNT(*) FROM transactions").fetchone()[0]
        if existing_tx == 0:
            rows: list[tuple[str, str, str, str, float]] = []
            start_date = today - timedelta(days=89)

            # Pemasukan bulanan (Gaji tanggal 1, Proyek/Penjualan pertengahan bulan)
            for m_ago in (2, 1, 0):
                m_start = _month_start(today, m_ago)
                if start_date <= m_start <= today:
                    rows.append((m_start.isoformat(), "INCOME", "Gaji", "Gaji Bulanan", 12000000.0))
                sales_day = m_start + timedelta(days=14)
                if start_date <= sales_day <= today:
                    rows.append((sales_day.isoformat(), "INCOME", "Penjualan", "Retainer Klien", 3500000.0))

            if not any(r[1] == "INCOME" for r in rows):
                rows.append((start_date.isoformat(), "INCOME", "Gaji", "Saldo Awal Gaji", 12000000.0))

            current_month_start = date(today.year, today.month, 1)

            cur = start_date
            while cur <= today:
                is_current_month = cur >= current_month_start

                # Makanan: pengeluaran bulan berjalan lebih tinggi untuk contoh deteksi lonjakan
                if is_current_month or rng.random() < 0.72:
                    food_amt = round(rng.uniform(75000, 145000) if is_current_month else rng.uniform(35000, 75000), -2)
                    rows.append((cur.isoformat(), "EXPENSE", "Makanan", "Makan & Belanja Harian", food_amt))

                # Transportasi: stabil antar bulan
                if rng.random() < 0.55:
                    rows.append((cur.isoformat(), "EXPENSE", "Transportasi", "BBM & Transport", round(rng.uniform(20000, 65000), -2)))

                # Pengeluaran berkala
                if cur.day in (5, 18):
                    rows.append((cur.isoformat(), "EXPENSE", "Utilitas", "Paket Data & Pulsa", 200000.0))
                if cur.day == 12:
                    rows.append((cur.isoformat(), "EXPENSE", "Software", "Langganan Aplikasi", 150000.0))
                if cur.day == 20 and not is_current_month:
                    rows.append((cur.isoformat(), "EXPENSE", "Kantor", "ATK & Perlengkapan", 250000.0))
                if is_current_month and cur.day == min(today.day, 7):
                    rows.append((cur.isoformat(), "EXPENSE", "Kantor", "Upgrade Meja & Kursi Kerja", 650000.0))

                cur += timedelta(days=1)

            conn.executemany(
                "INSERT INTO transactions (tx_date, type, category, description, amount) VALUES (?, ?, ?, ?, ?)",
                rows,
            )

        existing_bills = conn.execute("SELECT COUNT(*) FROM recurring_bills").fetchone()[0]
        if existing_bills == 0:
            bills = [
                ("Sewa Tempat / Kos", 3200000.0, 5, 1 if today.day > 5 else 0),
                ("Internet Fiber", 350000.0, 12, 1 if today.day > 12 else 0),
                ("Cloud Hosting", 250000.0, 18, 1 if today.day > 18 else 0),
                ("Listrik & Air", 450000.0, 25, 1 if today.day > 25 else 0),
                ("Asuransi Usaha", 300000.0, 28, 1 if today.day > 28 else 0),
            ]
            conn.executemany(
                "INSERT INTO recurring_bills (title, amount, due_day, is_paid_this_month) VALUES (?, ?, ?, ?)",
                bills,
            )


if __name__ == "__main__":
    import sys

    reset_flag = "--reset" in sys.argv
    seed_data(reset=reset_flag)
    print("Database berhasil di-seed (IDR).")
