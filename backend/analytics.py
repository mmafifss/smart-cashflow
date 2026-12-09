import calendar
from datetime import date, timedelta
from typing import Any

import pandas as pd

from database import db_session


def _shift_month(d: date, delta_months: int) -> tuple[int, int]:
    month = d.month + delta_months
    year = d.year
    while month <= 0:
        month += 12
        year -= 1
    while month > 12:
        month -= 12
        year += 1
    return year, month


def compute_dashboard_analytics(reference_date: date | None = None) -> dict[str, Any]:
    """Compute cashflow KPIs, daily balance chart, category breakdown, and spike alerts.

    All calculations are strictly bounded by `reference_date` (default: today)
    to prevent future-data leakage.
    """
    today = reference_date or date.today()
    today_iso = today.isoformat()

    with db_session() as conn:
        tx_rows = conn.execute(
            "SELECT id, tx_date, type, category, description, amount FROM transactions WHERE tx_date <= ?",
            (today_iso,),
        ).fetchall()
        bill_rows = conn.execute(
            "SELECT id, title, amount, due_day, is_paid_this_month FROM recurring_bills ORDER BY due_day ASC"
        ).fetchall()

    if tx_rows:
        df = pd.DataFrame([dict(r) for r in tx_rows])
        df["tx_date"] = pd.to_datetime(df["tx_date"]).dt.date
        df["amount"] = df["amount"].astype(float)
    else:
        df = pd.DataFrame(columns=["id", "tx_date", "type", "category", "description", "amount"])

    # 1. Current Cash Balance = sum(All Income) - sum(All Expenses)
    total_income = float(df.loc[df["type"] == "INCOME", "amount"].sum()) if not df.empty else 0.0
    total_expense = float(df.loc[df["type"] == "EXPENSE", "amount"].sum()) if not df.empty else 0.0
    current_balance = round(total_income - total_expense, 2)

    # 2. Average Daily Burn Rate over last 30 days (inclusive of today)
    window_start = today - timedelta(days=29)
    if not df.empty:
        last_30_expenses = df[
            (df["type"] == "EXPENSE") & (df["tx_date"] >= window_start) & (df["tx_date"] <= today)
        ]["amount"].sum()
    else:
        last_30_expenses = 0.0
    daily_burn_rate = round(float(last_30_expenses) / 30.0, 2)

    # 3. End-of-Month Balance Forecast
    last_day = calendar.monthrange(today.year, today.month)[1]
    remaining_days = max(0, last_day - today.day)

    bills = [dict(b) for b in bill_rows]
    unpaid_upcoming_bills = sum(
        float(b["amount"])
        for b in bills
        if not b["is_paid_this_month"] and int(b["due_day"]) >= today.day
    )
    projected_end_balance = round(
        current_balance - (daily_burn_rate * remaining_days) - unpaid_upcoming_bills,
        2,
    )

    # Monthly income for status threshold (fallback to avg prior monthly income if current month has 0)
    cur_month_start = date(today.year, today.month, 1)
    if not df.empty:
        cur_month_income = float(
            df[(df["type"] == "INCOME") & (df["tx_date"] >= cur_month_start) & (df["tx_date"] <= today)]["amount"].sum()
        )
        if cur_month_income <= 0:
            income_df = df[df["type"] == "INCOME"].copy()
            if not income_df.empty:
                income_df["ym"] = income_df["tx_date"].apply(lambda d: (d.year, d.month))
                cur_month_income = float(income_df.groupby("ym")["amount"].sum().mean())
    else:
        cur_month_income = 0.0

    if projected_end_balance <= 0:
        status = "DEFICIT WARNING"
    elif cur_month_income > 0 and projected_end_balance <= 0.20 * cur_month_income:
        status = "TIGHT"
    else:
        status = "SAFE"

    # 4. Spending Spike Detection (Current month vs average of previous 2 months, > 30% higher)
    prev1_y, prev1_m = _shift_month(today, -1)
    prev2_y, prev2_m = _shift_month(today, -2)

    spending_alerts: list[dict[str, Any]] = []
    category_breakdown: list[dict[str, Any]] = []

    if not df.empty:
        exp_df = df[df["type"] == "EXPENSE"].copy()
        if not exp_df.empty:
            exp_df["ym"] = exp_df["tx_date"].apply(lambda d: (d.year, d.month))

            cur_cat = (
                exp_df[exp_df["ym"] == (today.year, today.month)]
                .groupby("category")["amount"]
                .sum()
            )
            prev1_cat = exp_df[exp_df["ym"] == (prev1_y, prev1_m)].groupby("category")["amount"].sum()
            prev2_cat = exp_df[exp_df["ym"] == (prev2_y, prev2_m)].groupby("category")["amount"].sum()

            for cat, amt in cur_cat.sort_values(ascending=False).items():
                category_breakdown.append({"category": str(cat), "amount": round(float(amt), 2)})
                hist_avg = (float(prev1_cat.get(cat, 0.0)) + float(prev2_cat.get(cat, 0.0))) / 2.0
                if hist_avg > 0:
                    pct_change = ((float(amt) - hist_avg) / hist_avg) * 100.0
                    if pct_change > 30.0:
                        spending_alerts.append(
                            {
                                "category": str(cat),
                                "current_spend": round(float(amt), 2),
                                "historical_avg": round(hist_avg, 2),
                                "pct_increase": round(pct_change, 1),
                            }
                        )

    spending_alerts.sort(key=lambda x: x["pct_increase"], reverse=True)

    # 5. Daily Balance Chart (past 30 days actual + remaining days projected)
    chart_data: list[dict[str, Any]] = []
    if not df.empty:
        prior_df = df[df["tx_date"] < window_start]
        prior_inc = float(prior_df.loc[prior_df["type"] == "INCOME", "amount"].sum())
        prior_exp = float(prior_df.loc[prior_df["type"] == "EXPENSE", "amount"].sum())
        running_balance = prior_inc - prior_exp

        win_df = df[(df["tx_date"] >= window_start) & (df["tx_date"] <= today)]
        daily_net_map: dict[date, float] = {}
        for _, row in win_df.iterrows():
            d = row["tx_date"]
            signed = float(row["amount"]) if row["type"] == "INCOME" else -float(row["amount"])
            daily_net_map[d] = daily_net_map.get(d, 0.0) + signed
    else:
        running_balance = 0.0
        daily_net_map = {}

    cur = window_start
    while cur <= today:
        running_balance += daily_net_map.get(cur, 0.0)
        bal = round(running_balance, 2)
        chart_data.append(
            {
                "date": cur.isoformat(),
                "actual_balance": bal,
                "projected_balance": bal if cur == today else None,
            }
        )
        cur += timedelta(days=1)

    # Map unpaid bills by due_day for remaining days
    unpaid_by_day: dict[int, float] = {}
    for b in bills:
        if not b["is_paid_this_month"] and int(b["due_day"]) > today.day:
            day_num = min(int(b["due_day"]), last_day)
            unpaid_by_day[day_num] = unpaid_by_day.get(day_num, 0.0) + float(b["amount"])

    # If any unpaid bill is due today (due_day == today.day), subtract it on the first projected step
    # so the final projected day matches `projected_end_balance` exactly.
    due_today_unpaid = sum(
        float(b["amount"])
        for b in bills
        if not b["is_paid_this_month"] and int(b["due_day"]) == today.day
    )

    proj_running = current_balance
    for offset in range(1, remaining_days + 1):
        proj_date = today + timedelta(days=offset)
        proj_running -= daily_burn_rate
        proj_running -= unpaid_by_day.get(proj_date.day, 0.0)
        if offset == 1 and due_today_unpaid > 0:
            proj_running -= due_today_unpaid
        chart_data.append(
            {
                "date": proj_date.isoformat(),
                "actual_balance": None,
                "projected_balance": round(proj_running, 2),
            }
        )

    return {
        "as_of_date": today_iso,
        "kpis": {
            "current_balance": current_balance,
            "daily_burn_rate": daily_burn_rate,
            "projected_end_balance": projected_end_balance,
            "status": status,
            "monthly_income": round(cur_month_income, 2),
            "remaining_days": remaining_days,
            "unpaid_upcoming_bills": round(unpaid_upcoming_bills, 2),
        },
        "chart_data": chart_data,
        "category_breakdown": category_breakdown,
        "spending_alerts": spending_alerts,
    }


if __name__ == "__main__":
    # Minimal runnable self-check (verifies math & no-future-leakage invariants)
    from seed import seed_data

    seed_data()
    res = compute_dashboard_analytics()
    kpis = res["kpis"]
    assert isinstance(kpis["current_balance"], float)
    assert kpis["daily_burn_rate"] >= 0
    assert kpis["status"] in {"SAFE", "TIGHT", "DEFICIT WARNING"}
    if res["chart_data"]:
        last_point = res["chart_data"][-1]
        if kpis["remaining_days"] > 0:
            assert abs(last_point["projected_balance"] - kpis["projected_end_balance"]) < 0.1, (
                f"Mismatch: {last_point['projected_balance']} vs {kpis['projected_end_balance']}"
            )
    print("analytics self-check passed:", kpis)
