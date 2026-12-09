from contextlib import asynccontextmanager
from datetime import date
import io
from typing import Literal

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
from pydantic import BaseModel, Field

from analytics import compute_dashboard_analytics
from database import db_session
from seed import seed_data


@asynccontextmanager
async def lifespan(_: FastAPI):
    seed_data()
    yield


app = FastAPI(title="Smart Cashflow & End-of-Month Forecaster", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TransactionCreate(BaseModel):
    tx_date: date
    type: Literal["INCOME", "EXPENSE"]
    category: str = Field(..., min_length=1, max_length=50)
    description: str = Field(default="", max_length=255)
    amount: float = Field(..., gt=0)


@app.get("/api/dashboard")
def get_dashboard():
    return compute_dashboard_analytics()


@app.get("/api/transactions")
def list_transactions(limit: int = 100):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, tx_date, type, category, description, amount "
            "FROM transactions ORDER BY tx_date DESC, id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/transactions", status_code=201)
def create_transaction(payload: TransactionCreate):
    with db_session() as conn:
        cur = conn.execute(
            "INSERT INTO transactions (tx_date, type, category, description, amount) VALUES (?, ?, ?, ?, ?)",
            (
                payload.tx_date.isoformat(),
                payload.type,
                payload.category.strip(),
                payload.description.strip(),
                round(payload.amount, 2),
            ),
        )
        row = conn.execute(
            "SELECT id, tx_date, type, category, description, amount FROM transactions WHERE id = ?",
            (cur.lastrowid,),
        ).fetchone()
    return dict(row)


@app.post("/api/transactions/upload-csv")
async def upload_transactions_csv(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    content = await file.read()
    try:
        df = pd.read_csv(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {exc}") from exc

    df.columns = [str(c).strip().lower() for c in df.columns]
    required = {"date", "type", "category", "description", "amount"}
    missing = required - set(df.columns)
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"Missing required columns: {', '.join(sorted(missing))}",
        )

    rows_to_insert: list[tuple[str, str, str, str, float]] = []
    for idx, row in df.iterrows():
        try:
            parsed_date = pd.to_datetime(row["date"]).date().isoformat()
            tx_type = str(row["type"]).strip().upper()
            if tx_type not in {"INCOME", "EXPENSE"}:
                raise ValueError("type must be INCOME or EXPENSE")
            category = str(row["category"]).strip() or "Uncategorized"
            description = "" if pd.isna(row["description"]) else str(row["description"]).strip()
            amount = round(float(row["amount"]), 2)
            if amount <= 0:
                raise ValueError("amount must be positive")
            rows_to_insert.append((parsed_date, tx_type, category[:50], description[:255], amount))
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid data at CSV row {idx + 2}: {exc}",
            ) from exc

    with db_session() as conn:
        conn.executemany(
            "INSERT INTO transactions (tx_date, type, category, description, amount) VALUES (?, ?, ?, ?, ?)",
            rows_to_insert,
        )

    return {"inserted": len(rows_to_insert)}


@app.get("/api/bills")
def list_bills():
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, title, amount, due_day, is_paid_this_month FROM recurring_bills ORDER BY due_day ASC"
        ).fetchall()
    return [
        {
            "id": r["id"],
            "title": r["title"],
            "amount": r["amount"],
            "due_day": r["due_day"],
            "is_paid_this_month": bool(r["is_paid_this_month"]),
        }
        for r in rows
    ]


@app.patch("/api/bills/{bill_id}/toggle-paid")
def toggle_bill_paid(bill_id: int):
    with db_session() as conn:
        row = conn.execute(
            "SELECT id, title, amount, due_day, is_paid_this_month FROM recurring_bills WHERE id = ?",
            (bill_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Recurring bill not found.")
        new_val = 0 if row["is_paid_this_month"] else 1
        conn.execute(
            "UPDATE recurring_bills SET is_paid_this_month = ? WHERE id = ?",
            (new_val, bill_id),
        )
        updated = conn.execute(
            "SELECT id, title, amount, due_day, is_paid_this_month FROM recurring_bills WHERE id = ?",
            (bill_id,),
        ).fetchone()
    return {
        "id": updated["id"],
        "title": updated["title"],
        "amount": updated["amount"],
        "due_day": updated["due_day"],
        "is_paid_this_month": bool(updated["is_paid_this_month"]),
    }
