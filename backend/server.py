from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import logging
import uuid
import jwt
import bcrypt
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal, Dict, Any

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, Query
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict


# --------------------- MongoDB setup ---------------------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_ALGORITHM = "HS256"
JWT_SECRET = os.environ['JWT_SECRET']


def now_utc() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_token(user_id: str, role: str, ttl_minutes: int = 60 * 24 * 7) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ttl_minutes),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


# --------------------- PDF ---------------------
def _fmt_inr(n: float) -> str:
    return f"Rs. {float(n or 0):,.2f}"


def build_invoice_pdf(inv: dict, settings: dict) -> bytes:
    from io import BytesIO
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm,
                            topMargin=15 * mm, bottomMargin=15 * mm,
                            title=f"Invoice {inv.get('invoice_number','')}")
    styles = getSampleStyleSheet()
    GOLD = colors.HexColor("#B49354")
    INK = colors.HexColor("#0A0A0A")
    MUTED = colors.HexColor("#6B6B6B")
    LINE = colors.HexColor("#D4D4D4")

    h_store = ParagraphStyle("h_store", parent=styles["Heading1"], fontName="Times-Bold",
                             fontSize=20, textColor=INK, leading=22, spaceAfter=2)
    small = ParagraphStyle("small", parent=styles["Normal"], fontSize=8, textColor=MUTED, leading=10)
    label = ParagraphStyle("label", parent=styles["Normal"], fontSize=7, textColor=MUTED, leading=9,
                           letterSpacing=1)
    body = ParagraphStyle("body", parent=styles["Normal"], fontSize=9, textColor=INK, leading=11)
    inv_no = ParagraphStyle("inv_no", parent=styles["Normal"], fontName="Times-Bold",
                            fontSize=14, textColor=INK, alignment=2)
    tag = ParagraphStyle("tag", parent=styles["Normal"], fontSize=7, textColor=GOLD,
                         alignment=2, letterSpacing=2)

    story = []

    # Header
    left = [
        Paragraph(settings.get("store_name", "BM Jewellers"), h_store),
        Paragraph((settings.get("address") or "").replace("\n", "<br/>"), small),
        Paragraph(f"Phone: {settings.get('phone','')}", small),
        Paragraph(f"GSTIN: {settings.get('gst_number','')}", small),
    ]
    right = [
        Paragraph("TAX INVOICE", tag),
        Spacer(1, 2),
        Paragraph(inv.get("invoice_number", ""), inv_no),
        Paragraph(inv.get("created_at", "")[:19].replace("T", " "), small),
    ]
    head = Table([[left, right]], colWidths=[110 * mm, 60 * mm])
    head.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.6, INK),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(head)
    story.append(Spacer(1, 8))

    # Customer
    cust_lines = [
        Paragraph("BILL TO", label),
        Paragraph(f"<b>{inv.get('customer_name','')}</b>", body),
        Paragraph(inv.get("customer_mobile", ""), body),
        Paragraph((inv.get("customer_address", "") or "").replace("\n", "<br/>"), body),
    ]
    if inv.get("customer_gst"):
        cust_lines.append(Paragraph(f"GSTIN: {inv['customer_gst']}", body))
    story.append(Table([[cust_lines]], colWidths=[170 * mm]))
    story.append(Spacer(1, 10))

    # Items table
    rows = [["#", "Description", "HSN", "Net Wt", "Rate", "Metal", "Making", "Stone", "Total"]]
    for i, it in enumerate(inv.get("items", []), 1):
        rows.append([
            str(i),
            f"{it.get('name','')}\n{it.get('category','')} · {it.get('purity','')}",
            it.get("hsn_code", "") or "-",
            f"{float(it.get('net_weight',0)):.3f} g",
            _fmt_inr(it.get("rate_per_gram", 0)),
            _fmt_inr(it.get("metal_value", 0)),
            _fmt_inr((it.get("making_amount", 0) or 0) + (it.get("wastage_amount", 0) or 0)),
            _fmt_inr(it.get("stone_charges", 0)),
            _fmt_inr(it.get("line_total", 0)),
        ])
    tbl = Table(rows, colWidths=[8 * mm, 42 * mm, 14 * mm, 18 * mm, 20 * mm, 22 * mm,
                                 18 * mm, 14 * mm, 24 * mm], repeatRows=1)
    tbl.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("LINEBELOW", (0, 0), (-1, 0), 1, INK),
        ("LINEABOVE", (0, 0), (-1, 0), 1, INK),
        ("LINEBELOW", (0, 1), (-1, -1), 0.3, LINE),
        ("ALIGN", (3, 0), (-1, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TEXTCOLOR", (0, 0), (-1, -1), INK),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(tbl)
    story.append(Spacer(1, 8))

    # Totals box on the right
    tot_rows = [["Subtotal", _fmt_inr(inv.get("subtotal", 0))]]
    if inv.get("discount", 0):
        tot_rows.append(["Discount", f"- {_fmt_inr(inv['discount'])}"])
    if inv.get("exchange_value", 0):
        tot_rows.append(["Old Gold Exchange", f"- {_fmt_inr(inv['exchange_value'])}"])
        if inv.get("exchange_weight"):
            tot_rows.append([f"  ({inv.get('exchange_metal','Gold')} {inv.get('exchange_weight',0)}g @ {_fmt_inr(inv.get('exchange_rate',0))})", ""])
    tot_rows.append(["Taxable", _fmt_inr(inv.get("taxable", 0))])
    tot_rows.append([f"CGST @ {inv.get('cgst_rate',0)}%", _fmt_inr(inv.get("cgst", 0))])
    tot_rows.append([f"SGST @ {inv.get('sgst_rate',0)}%", _fmt_inr(inv.get("sgst", 0))])
    tot_rows.append(["Grand Total", _fmt_inr(inv.get("grand_total", 0))])
    tot_rows.append(["Paid", _fmt_inr(inv.get("paid_amount", 0))])
    if (inv.get("balance", 0) or 0) > 0.01:
        tot_rows.append(["Balance", _fmt_inr(inv["balance"])])
    ttable = Table(tot_rows, colWidths=[42 * mm, 38 * mm])
    n = len(tot_rows)
    grand_idx = next((i for i, r in enumerate(tot_rows) if r[0] == "Grand Total"), n - 1)
    ttable.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("TEXTCOLOR", (0, 0), (-1, -1), INK),
        ("LINEABOVE", (0, grand_idx), (-1, grand_idx), 1, INK),
        ("FONTNAME", (0, grand_idx), (-1, grand_idx), "Helvetica-Bold"),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))
    story.append(Table([["", ttable]], colWidths=[90 * mm, 80 * mm]))
    story.append(Spacer(1, 10))

    # Payment line
    pay_str = " · ".join([f"{p.get('method','')} {_fmt_inr(p.get('amount',0))}" for p in inv.get("payments", [])])
    story.append(Paragraph(f"<b>Payment:</b> {pay_str or 'N/A'}", small))
    story.append(Spacer(1, 12))

    # Footer
    terms = (settings.get("terms") or "").replace("\n", "<br/>")
    footer_left = [
        Paragraph("TERMS &amp; CONDITIONS", label),
        Paragraph(terms, small),
    ]
    footer_right = [
        Paragraph(settings.get("footer_message", "Thank you for your business."),
                  ParagraphStyle("ft", parent=styles["Normal"], fontName="Times-Italic",
                                 fontSize=10, alignment=2, textColor=INK)),
        Spacer(1, 18),
        Paragraph("__________________________", ParagraphStyle("sig", parent=styles["Normal"], alignment=2, fontSize=8)),
        Paragraph(f"For {settings.get('store_name','BM Jewellers')} — Authorised Signatory",
                  ParagraphStyle("sigl", parent=styles["Normal"], alignment=2, fontSize=7, textColor=MUTED)),
    ]
    foot = Table([[footer_left, footer_right]], colWidths=[100 * mm, 70 * mm])
    foot.setStyle(TableStyle([
        ("LINEABOVE", (0, 0), (-1, 0), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(foot)

    doc.build(story)
    return buf.getvalue()


# --------------------- App ---------------------
app = FastAPI(title="BM Jewellers API")
api = APIRouter(prefix="/api")


# --------------------- Auth helpers ---------------------
async def get_current_user(request: Request) -> Dict[str, Any]:
    token = None
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        token = auth[7:]
    if not token:
        token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


async def require_admin(user: Dict[str, Any] = Depends(get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    return user


# --------------------- Models ---------------------
class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: Literal["admin", "staff"] = "staff"


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: str


class InventoryItem(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    sku: str
    barcode: Optional[str] = None
    category: Literal["Gold", "Silver", "Diamond", "Platinum", "Other"] = "Gold"
    purity: str = "22K"
    hsn_code: Optional[str] = ""
    hallmark: Optional[str] = ""
    gross_weight: float = 0
    net_weight: float = 0
    stone_weight: float = 0
    pieces: int = 1
    purchase_cost: float = 0
    selling_price: float = 0
    making_charges: float = 0
    stone_charges: float = 0
    stock_qty: int = 0
    low_stock_threshold: int = 2
    image: Optional[str] = ""  # base64 or URL
    notes: Optional[str] = ""
    created_at: str = Field(default_factory=now_utc)
    updated_at: str = Field(default_factory=now_utc)


class Customer(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    mobile: str
    address: Optional[str] = ""
    gst_number: Optional[str] = ""
    notes: Optional[str] = ""
    total_purchases: float = 0
    outstanding: float = 0
    created_at: str = Field(default_factory=now_utc)


class MetalRate(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    gold_24k: float = 0
    gold_22k: float = 0
    gold_18k: float = 0
    silver: float = 0
    date: str = Field(default_factory=now_utc)


class InvoiceItem(BaseModel):
    item_id: Optional[str] = None
    name: str
    category: str = "Gold"
    purity: str = "22K"
    hsn_code: Optional[str] = ""
    gross_weight: float = 0
    net_weight: float = 0
    stone_weight: float = 0
    pieces: int = 1
    rate_per_gram: float = 0
    metal_value: float = 0
    making_type: Literal["fixed", "percent"] = "percent"
    making_value: float = 0
    making_amount: float = 0
    wastage_type: Literal["fixed", "percent"] = "percent"
    wastage_value: float = 0
    wastage_amount: float = 0
    stone_charges: float = 0
    other_charges: float = 0
    line_total: float = 0


class Payment(BaseModel):
    method: Literal["Cash", "UPI", "Card", "Bank Transfer"]
    amount: float


class Invoice(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    invoice_number: str
    customer_id: Optional[str] = None
    customer_name: str
    customer_mobile: str = ""
    customer_address: str = ""
    customer_gst: str = ""
    items: List[InvoiceItem] = []
    subtotal: float = 0
    discount: float = 0
    taxable: float = 0
    cgst_rate: float = 1.5
    sgst_rate: float = 1.5
    cgst: float = 0
    sgst: float = 0
    exchange_value: float = 0
    exchange_metal: Optional[Literal["Gold", "Silver", ""]] = ""
    exchange_weight: float = 0
    exchange_rate: float = 0
    grand_total: float = 0
    payments: List[Payment] = []
    paid_amount: float = 0
    balance: float = 0
    notes: Optional[str] = ""
    created_at: str = Field(default_factory=now_utc)
    created_by: Optional[str] = None
    modified_at: Optional[str] = None
    is_cancelled: bool = False
    cancellation_reason: Optional[str] = ""
    cancelled_at: Optional[str] = None


class ExchangeEntry(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    customer_name: str
    mobile: str = ""
    weight: float = 0
    purity: str = "22K"
    rate_per_gram: float = 0
    deduction_percent: float = 0
    final_value: float = 0
    linked_invoice_id: Optional[str] = None
    created_at: str = Field(default_factory=now_utc)


class StoreSettings(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = "default"
    store_name: str = "BM Jewellers"
    logo: str = ""
    address: str = ""
    phone: str = ""
    gst_number: str = ""
    invoice_prefix: str = "BMJ"
    footer_message: str = "Thank you for shopping with us!"
    terms: str = "Goods once sold cannot be returned."
    upi_qr: str = ""
    cgst_rate: float = 1.5
    sgst_rate: float = 1.5


# --------------------- Auth Endpoints ---------------------
@api.post("/auth/login")
async def login(body: LoginIn, response: Response):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_token(user["id"], user["role"])
    response.set_cookie("access_token", token, httponly=True, secure=False, samesite="lax", max_age=60 * 60 * 24 * 7, path="/")
    return {"token": token, "user": {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"]}}


@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user


@api.post("/auth/register")
async def register(body: UserCreate, _: dict = Depends(require_admin)):
    email = body.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already exists")
    doc = {
        "id": str(uuid.uuid4()),
        "email": email,
        "password_hash": hash_password(body.password),
        "name": body.name,
        "role": body.role,
        "created_at": now_utc(),
    }
    await db.users.insert_one(doc)
    return {"id": doc["id"], "email": doc["email"], "name": doc["name"], "role": doc["role"]}


@api.get("/auth/users")
async def list_users(_: dict = Depends(require_admin)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return users


@api.delete("/auth/users/{user_id}")
async def delete_user(user_id: str, admin: dict = Depends(require_admin)):
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    await db.users.delete_one({"id": user_id})
    return {"ok": True}


# --------------------- Inventory ---------------------
@api.get("/inventory")
async def list_inventory(q: Optional[str] = None, category: Optional[str] = None, _=Depends(get_current_user)):
    query: dict = {}
    if category and category != "All":
        query["category"] = category
    if q:
        query["$or"] = [
            {"name": {"$regex": q, "$options": "i"}},
            {"sku": {"$regex": q, "$options": "i"}},
            {"barcode": {"$regex": q, "$options": "i"}},
        ]
    items = await db.inventory.find(query, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return items


@api.post("/inventory")
async def create_inventory(item: InventoryItem, _=Depends(get_current_user)):
    if not item.barcode:
        item.barcode = item.sku
    if await db.inventory.find_one({"sku": item.sku}):
        raise HTTPException(status_code=400, detail="SKU already exists")
    await db.inventory.insert_one(item.model_dump())
    await db.audit_log.insert_one({"id": str(uuid.uuid4()), "type": "inventory_create", "item_id": item.id, "qty": item.stock_qty, "at": now_utc()})
    return item.model_dump()


@api.put("/inventory/{item_id}")
async def update_inventory(item_id: str, item: InventoryItem, _=Depends(get_current_user)):
    existing = await db.inventory.find_one({"id": item_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Item not found")
    update = item.model_dump()
    update["id"] = item_id
    update["updated_at"] = now_utc()
    await db.inventory.update_one({"id": item_id}, {"$set": update})
    return update


@api.delete("/inventory/{item_id}")
async def delete_inventory(item_id: str, _=Depends(require_admin)):
    await db.inventory.delete_one({"id": item_id})
    return {"ok": True}


@api.post("/inventory/{item_id}/stock")
async def adjust_stock(item_id: str, body: Dict[str, Any], user=Depends(get_current_user)):
    delta = int(body.get("delta", 0))
    reason = body.get("reason", "manual")
    item = await db.inventory.find_one({"id": item_id})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    new_qty = item.get("stock_qty", 0) + delta
    await db.inventory.update_one({"id": item_id}, {"$set": {"stock_qty": new_qty, "updated_at": now_utc()}})
    await db.audit_log.insert_one({"id": str(uuid.uuid4()), "type": "stock_adjust", "item_id": item_id, "delta": delta, "reason": reason, "by": user["id"], "at": now_utc()})
    return {"stock_qty": new_qty}


@api.get("/inventory/audit-log")
async def audit_log(_=Depends(get_current_user)):
    logs = await db.audit_log.find({}, {"_id": 0}).sort("at", -1).limit(200).to_list(200)
    return logs


# --------------------- Customers ---------------------
@api.get("/customers")
async def list_customers(q: Optional[str] = None, _=Depends(get_current_user)):
    query: dict = {}
    if q:
        query["$or"] = [{"name": {"$regex": q, "$options": "i"}}, {"mobile": {"$regex": q, "$options": "i"}}]
    cs = await db.customers.find(query, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return cs


@api.post("/customers")
async def create_customer(c: Customer, _=Depends(get_current_user)):
    await db.customers.insert_one(c.model_dump())
    return c.model_dump()


@api.put("/customers/{cid}")
async def update_customer(cid: str, c: Customer, _=Depends(get_current_user)):
    c.id = cid
    await db.customers.update_one({"id": cid}, {"$set": c.model_dump()})
    return c.model_dump()


@api.delete("/customers/{cid}")
async def delete_customer(cid: str, _=Depends(require_admin)):
    await db.customers.delete_one({"id": cid})
    return {"ok": True}


@api.get("/customers/{cid}/history")
async def customer_history(cid: str, _=Depends(get_current_user)):
    invs = await db.invoices.find({"customer_id": cid}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return invs


# --------------------- Metal Rates ---------------------
@api.get("/rates/current")
async def current_rate(_=Depends(get_current_user)):
    r = await db.rates.find({}, {"_id": 0}).sort("date", -1).limit(1).to_list(1)
    return r[0] if r else {"gold_24k": 0, "gold_22k": 0, "gold_18k": 0, "silver": 0, "date": now_utc()}


@api.post("/rates")
async def create_rate(r: MetalRate, _=Depends(require_admin)):
    await db.rates.insert_one(r.model_dump())
    return r.model_dump()


@api.get("/rates/history")
async def rate_history(_=Depends(get_current_user)):
    r = await db.rates.find({}, {"_id": 0}).sort("date", -1).limit(50).to_list(50)
    return r


# --------------------- Invoices ---------------------
async def next_invoice_number() -> str:
    settings = await db.settings.find_one({"id": "default"}, {"_id": 0}) or {}
    prefix = settings.get("invoice_prefix", "BMJ")
    counter = await db.counters.find_one_and_update(
        {"id": "invoice"}, {"$inc": {"seq": 1}}, upsert=True, return_document=True
    )
    seq = counter["seq"] if counter else 1
    year = datetime.now(timezone.utc).strftime("%y")
    return f"{prefix}/{year}/{seq:05d}"


@api.get("/invoices")
async def list_invoices(q: Optional[str] = None, _=Depends(get_current_user)):
    query: dict = {}
    if q:
        query["$or"] = [
            {"invoice_number": {"$regex": q, "$options": "i"}},
            {"customer_name": {"$regex": q, "$options": "i"}},
            {"customer_mobile": {"$regex": q, "$options": "i"}},
        ]
    invs = await db.invoices.find(query, {"_id": 0}).sort("created_at", -1).limit(500).to_list(500)
    return invs


@api.get("/invoices/{iid}")
async def get_invoice(iid: str, _=Depends(get_current_user)):
    inv = await db.invoices.find_one({"id": iid}, {"_id": 0})
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return inv


@api.get("/invoices/{iid}/pdf")
async def invoice_pdf(iid: str, _=Depends(get_current_user)):
    inv = await db.invoices.find_one({"id": iid}, {"_id": 0})
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    settings = await db.settings.find_one({"id": "default"}, {"_id": 0}) or {}
    pdf_bytes = build_invoice_pdf(inv, settings)
    from fastapi.responses import Response as FResponse
    fname = f"invoice-{inv['invoice_number'].replace('/', '-')}.pdf"
    return FResponse(content=pdf_bytes, media_type="application/pdf",
                     headers={"Content-Disposition": f'attachment; filename="{fname}"'})



@api.post("/invoices")
async def create_invoice(inv: Invoice, user=Depends(get_current_user)):
    inv.invoice_number = await next_invoice_number()
    inv.created_by = user["id"]
    # Auto deduct stock
    for it in inv.items:
        if it.item_id:
            await db.inventory.update_one({"id": it.item_id}, {"$inc": {"stock_qty": -it.pieces}})
            await db.audit_log.insert_one({"id": str(uuid.uuid4()), "type": "sale", "item_id": it.item_id, "delta": -it.pieces, "invoice_id": inv.id, "at": now_utc()})
    if inv.customer_id:
        await db.customers.update_one({"id": inv.customer_id}, {"$inc": {"total_purchases": inv.grand_total, "outstanding": inv.balance}})
    await db.invoices.insert_one(inv.model_dump())
    # Exchange ledger entry
    if inv.exchange_value > 0 and inv.exchange_weight > 0:
        await db.exchange_ledger.insert_one({
            "id": str(uuid.uuid4()),
            "invoice_id": inv.id, "invoice_number": inv.invoice_number,
            "customer_id": inv.customer_id, "customer_name": inv.customer_name,
            "metal": inv.exchange_metal or "Gold", "weight": inv.exchange_weight,
            "rate_per_gram": inv.exchange_rate, "amount": inv.exchange_value,
            "date": inv.created_at, "active": True,
        })
    return inv.model_dump()


@api.put("/invoices/{iid}")
async def update_invoice(iid: str, inv: Invoice, user=Depends(get_current_user)):
    existing = await db.invoices.find_one({"id": iid}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if existing.get("is_cancelled"):
        raise HTTPException(status_code=400, detail="Cannot edit a cancelled invoice")
    # Inventory delta: restore old, deduct new
    old_qty = {it["item_id"]: it["pieces"] for it in existing.get("items", []) if it.get("item_id")}
    new_qty = {it.item_id: it.pieces for it in inv.items if it.item_id}
    for iid_k, q in old_qty.items():
        await db.inventory.update_one({"id": iid_k}, {"$inc": {"stock_qty": q}})
    for iid_k, q in new_qty.items():
        await db.inventory.update_one({"id": iid_k}, {"$inc": {"stock_qty": -q}})
    # Customer total adjustment
    old_total = existing.get("grand_total", 0); old_bal = existing.get("balance", 0)
    if existing.get("customer_id"):
        await db.customers.update_one({"id": existing["customer_id"]}, {"$inc": {"total_purchases": -old_total, "outstanding": -old_bal}})
    if inv.customer_id:
        await db.customers.update_one({"id": inv.customer_id}, {"$inc": {"total_purchases": inv.grand_total, "outstanding": inv.balance}})
    # Preserve immutable fields
    inv.id = iid
    inv.invoice_number = existing["invoice_number"]
    inv.created_at = existing["created_at"]
    inv.created_by = existing.get("created_by")
    inv.modified_at = now_utc()
    await db.invoices.update_one({"id": iid}, {"$set": inv.model_dump()})
    # Refresh ledger entry
    await db.exchange_ledger.delete_many({"invoice_id": iid})
    if inv.exchange_value > 0 and inv.exchange_weight > 0:
        await db.exchange_ledger.insert_one({
            "id": str(uuid.uuid4()),
            "invoice_id": inv.id, "invoice_number": inv.invoice_number,
            "customer_id": inv.customer_id, "customer_name": inv.customer_name,
            "metal": inv.exchange_metal or "Gold", "weight": inv.exchange_weight,
            "rate_per_gram": inv.exchange_rate, "amount": inv.exchange_value,
            "date": inv.created_at, "active": True,
        })
    await db.audit_log.insert_one({"id": str(uuid.uuid4()), "type": "invoice_edit", "invoice_id": iid, "by": user["id"], "at": now_utc()})
    return inv.model_dump()


@api.post("/invoices/{iid}/cancel")
async def cancel_invoice(iid: str, body: Dict[str, Any], user=Depends(get_current_user)):
    inv = await db.invoices.find_one({"id": iid}, {"_id": 0})
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if inv.get("is_cancelled"):
        raise HTTPException(status_code=400, detail="Already cancelled")
    reason = body.get("reason", "").strip()
    if not reason:
        raise HTTPException(status_code=400, detail="Cancellation reason is required")
    # Restore inventory
    for it in inv.get("items", []):
        if it.get("item_id"):
            await db.inventory.update_one({"id": it["item_id"]}, {"$inc": {"stock_qty": it.get("pieces", 0)}})
            await db.audit_log.insert_one({"id": str(uuid.uuid4()), "type": "cancel_restore", "item_id": it["item_id"], "delta": it.get("pieces", 0), "invoice_id": iid, "at": now_utc()})
    # Reverse customer totals
    if inv.get("customer_id"):
        await db.customers.update_one({"id": inv["customer_id"]}, {"$inc": {"total_purchases": -inv.get("grand_total", 0), "outstanding": -inv.get("balance", 0)}})
    await db.invoices.update_one({"id": iid}, {"$set": {
        "is_cancelled": True, "cancellation_reason": reason,
        "cancelled_at": now_utc(), "modified_at": now_utc(),
    }})
    await db.exchange_ledger.update_many({"invoice_id": iid}, {"$set": {"active": False}})
    return {"ok": True}


@api.delete("/invoices/{iid}")
async def delete_invoice(iid: str, _=Depends(require_admin)):
    await db.invoices.delete_one({"id": iid})
    return {"ok": True}


# --------------------- Old Gold Exchange ---------------------
@api.get("/exchange-ledger")
async def exchange_ledger(_=Depends(get_current_user)):
    rows = await db.exchange_ledger.find({}, {"_id": 0}).sort("date", -1).to_list(1000)
    return rows


@api.get("/exchanges")
async def list_exchanges(_=Depends(get_current_user)):
    ex = await db.exchanges.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return ex


@api.post("/exchanges")
async def create_exchange(e: ExchangeEntry, _=Depends(get_current_user)):
    await db.exchanges.insert_one(e.model_dump())
    return e.model_dump()


# --------------------- Settings ---------------------
@api.get("/settings")
async def get_settings(_=Depends(get_current_user)):
    s = await db.settings.find_one({"id": "default"}, {"_id": 0})
    if not s:
        s = StoreSettings().model_dump()
        await db.settings.insert_one(s)
    return s


@api.put("/settings")
async def update_settings(s: StoreSettings, _: dict = Depends(require_admin)):
    doc = s.model_dump()
    doc["id"] = "default"
    await db.settings.update_one({"id": "default"}, {"$set": doc}, upsert=True)
    return s.model_dump() | {"id": "default"}


# --------------------- Dashboard ---------------------
@api.get("/dashboard/stats")
async def dashboard_stats(_=Depends(get_current_user)):
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    month_start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()

    invoices = await db.invoices.find({}, {"_id": 0}).to_list(5000)
    today_sales = sum(i["grand_total"] for i in invoices if i.get("created_at", "") >= today_start)
    month_sales = sum(i["grand_total"] for i in invoices if i.get("created_at", "") >= month_start)
    total_invoices = len(invoices)

    inventory = await db.inventory.find({}, {"_id": 0}).to_list(5000)
    total_items = sum(i.get("stock_qty", 0) for i in inventory)
    inventory_value = sum(i.get("selling_price", 0) * i.get("stock_qty", 0) for i in inventory)
    low_stock = [i for i in inventory if i.get("stock_qty", 0) <= i.get("low_stock_threshold", 2)]

    recent = sorted(invoices, key=lambda x: x.get("created_at", ""), reverse=True)[:8]

    return {
        "today_sales": today_sales,
        "month_sales": month_sales,
        "total_invoices": total_invoices,
        "total_items": total_items,
        "inventory_value": inventory_value,
        "low_stock_count": len(low_stock),
        "low_stock_items": low_stock[:10],
        "recent_invoices": recent,
    }


# --------------------- Reports ---------------------
@api.get("/reports/sales")
async def report_sales(period: str = "daily", _=Depends(get_current_user)):
    invs = await db.invoices.find({}, {"_id": 0}).to_list(5000)
    buckets: Dict[str, float] = {}
    fmt = {"daily": "%Y-%m-%d", "weekly": "%Y-W%U", "monthly": "%Y-%m", "yearly": "%Y"}.get(period, "%Y-%m-%d")
    for i in invs:
        try:
            dt = datetime.fromisoformat(i["created_at"].replace("Z", "+00:00"))
            key = dt.strftime(fmt)
            buckets[key] = buckets.get(key, 0) + i.get("grand_total", 0)
        except Exception:
            continue
    rows = sorted([{"period": k, "total": v} for k, v in buckets.items()], key=lambda x: x["period"])
    return rows


@api.get("/reports/top-customers")
async def top_customers(_=Depends(get_current_user)):
    cs = await db.customers.find({}, {"_id": 0}).sort("total_purchases", -1).limit(20).to_list(20)
    return cs


@api.get("/reports/payment-summary")
async def payment_summary(_=Depends(get_current_user)):
    invs = await db.invoices.find({}, {"_id": 0}).to_list(5000)
    summary: Dict[str, float] = {}
    for i in invs:
        for p in i.get("payments", []):
            summary[p["method"]] = summary.get(p["method"], 0) + p["amount"]
    return [{"method": k, "total": v} for k, v in summary.items()]


@api.get("/reports/gst")
async def gst_summary(_=Depends(get_current_user)):
    invs = await db.invoices.find({}, {"_id": 0}).to_list(5000)
    total_taxable = sum(i.get("taxable", 0) for i in invs)
    total_cgst = sum(i.get("cgst", 0) for i in invs)
    total_sgst = sum(i.get("sgst", 0) for i in invs)
    return {"taxable": total_taxable, "cgst": total_cgst, "sgst": total_sgst, "total_tax": total_cgst + total_sgst}


# --------------------- Health ---------------------
@api.get("/")
async def root():
    return {"app": "BM Jewellers API", "status": "ok"}


# --------------------- Startup ---------------------
@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.inventory.create_index("sku", unique=True)
    await db.invoices.create_index("invoice_number")
    # seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@bmjewellers.com").lower()
    admin_pw = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "password_hash": hash_password(admin_pw),
            "name": "Administrator",
            "role": "admin",
            "created_at": now_utc(),
        })
    # seed default settings
    if not await db.settings.find_one({"id": "default"}):
        await db.settings.insert_one(StoreSettings().model_dump())


@app.on_event("shutdown")
async def shutdown():
    client.close()


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
