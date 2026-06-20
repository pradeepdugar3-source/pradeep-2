"""Backend smoke test for BM Jewellers - schema corrected."""
import sys, time, requests, json
BASE = "https://ornament-plus.preview.emergentagent.com/api"
results = {"passed": [], "failed": []}

def lp(n, info=""): print(f"PASS: {n} {info}"); results["passed"].append(n)
def lf(n, info=""): print(f"FAIL: {n} -> {info}"); results["failed"].append({"area": n, "issue": info})

def req(m, p, token=None, **kw):
    h = kw.pop("headers", {})
    if token: h["Authorization"] = f"Bearer {token}"
    return requests.request(m, BASE + p, headers=h, timeout=20, **kw)

# Login
r = req("POST", "/auth/login", json={"email": "admin@bmjewellers.com", "password": "admin123"})
token = r.json()["token"]
lp("auth/login")

# Inventory POST with sku
sku = f"SKU{int(time.time())}"
inv_payload = {"name": "Test Ring", "sku": sku, "category": "Gold", "purity": "22K",
               "net_weight": 9.5, "gross_weight": 10.0, "stock_qty": 5, "selling_price": 100000}
r = req("POST", "/inventory", token=token, json=inv_payload)
if r.status_code in (200, 201):
    item_id = r.json().get("id"); lp("inventory POST", f"id={item_id}")
else:
    lf("inventory POST", f"{r.status_code} {r.text[:200]}"); item_id = None

# Inventory search & filter
r = req("GET", f"/inventory?search={sku}", token=token)
if r.status_code == 200 and any(i.get("id") == item_id for i in r.json()):
    lp("inventory search")
else:
    lf("inventory search", f"{r.status_code} {r.text[:200]}")

r = req("GET", "/inventory?category=Gold", token=token)
if r.status_code == 200 and all(i.get("category") == "Gold" for i in r.json()):
    lp("inventory category filter")
else:
    lf("inventory category filter", f"{r.status_code}")

# Stock delta
if item_id:
    r = req("POST", f"/inventory/{item_id}/stock", token=token, json={"delta": -1})
    if r.status_code == 200 and r.json().get("stock_qty") == 4:
        lp("inventory stock delta -1")
    else:
        lf("inventory stock delta", f"{r.status_code} body={r.text[:200]}")

# PUT inventory
if item_id:
    r = req("PUT", f"/inventory/{item_id}", token=token, json={"name":"Test Ring","sku":sku,"category":"Gold","purity":"22K","stock_qty":10})
    if r.status_code == 200:
        lp("inventory PUT")
    else:
        lf("inventory PUT", f"{r.status_code} {r.text[:200]}")

# Customer with mobile
mob = f"99999{int(time.time())%100000}"
r = req("POST", "/customers", token=token, json={"name": "Test Cust", "mobile": mob})
if r.status_code in (200, 201):
    cust_id = r.json().get("id"); lp("customers POST", f"id={cust_id}")
else:
    lf("customers POST", f"{r.status_code} {r.text[:200]}"); cust_id = None

r = req("GET", "/customers?search=Test", token=token)
if r.status_code == 200 and any(c.get("id") == cust_id for c in r.json()):
    lp("customers search")
else:
    lf("customers search", f"{r.status_code}")

if cust_id:
    r = req("GET", f"/customers/{cust_id}/history", token=token)
    if r.status_code == 200: lp("customers history")
    else: lf("customers history", f"{r.status_code}")

# Invoice with customer_name
if item_id and cust_id:
    inv_body = {
        "invoice_number": "",  # autoset by server
        "customer_id": cust_id,
        "customer_name": "Test Cust",
        "customer_mobile": mob,
        "items": [{"item_id": item_id, "name": "Test Ring", "category": "Gold",
                   "purity": "22K", "net_weight": 9.5, "rate_per_gram": 6900,
                   "pieces": 1, "line_total": 65550}],
        "subtotal": 65550, "taxable": 65550, "cgst": 983.25, "sgst": 983.25,
        "grand_total": 67516.50,
        "payments": [{"method": "Cash", "amount": 67516.50}],
        "paid_amount": 67516.50, "balance": 0
    }
    r = req("POST", "/invoices", token=token, json=inv_body)
    if r.status_code in (200, 201):
        inv_num = r.json().get("invoice_number", "")
        invoice_id = r.json().get("id")
        if inv_num.startswith("BMJ/"):
            lp("invoice POST", f"num={inv_num}")
        else:
            lf("invoice POST inv_num format", f"got {inv_num}")
    else:
        lf("invoice POST", f"{r.status_code} {r.text[:300]}"); invoice_id = None
else:
    invoice_id = None

r = req("GET", "/invoices", token=token)
if r.status_code == 200:
    lp("invoices GET", f"count={len(r.json())}")
else:
    lf("invoices GET", f"{r.status_code}")

if invoice_id:
    r = req("GET", f"/invoices/{invoice_id}", token=token)
    if r.status_code == 200: lp("invoice GET by id")
    else: lf("invoice GET by id", f"{r.status_code}")
    # check stock was deducted to 9 (was 10, -1 piece)
    r = req("GET", f"/inventory", token=token)
    items = [i for i in r.json() if i.get("id") == item_id]
    if items and items[0].get("stock_qty") == 9:
        lp("invoice stock deduction")
    else:
        lf("invoice stock deduction", f"stock={items[0].get('stock_qty') if items else 'n/a'}")
    # check customer total_purchases updated
    r = req("GET", f"/customers", token=token)
    custs = [c for c in r.json() if c.get("id") == cust_id]
    if custs and custs[0].get("total_purchases", 0) > 0:
        lp("customer total_purchases updated", str(custs[0].get("total_purchases")))
    else:
        lf("customer total_purchases", str(custs))

# Exchanges
if cust_id:
    r = req("POST", "/exchanges", token=token, json={
        "customer_name": "Test Cust", "mobile": mob,
        "weight": 5.0, "purity": "22K", "rate_per_gram": 6500.0,
        "deduction_percent": 5.0, "final_value": 30875
    })
    if r.status_code in (200, 201): lp("exchanges POST")
    else: lf("exchanges POST", f"{r.status_code} {r.text[:200]}")

# Reports/Dashboard quick re-test
r = req("GET", "/dashboard/stats", token=token)
if r.status_code == 200 and "today_sales" in r.json():
    d = r.json()
    lp("dashboard/stats", f"today_sales={d.get('today_sales')} recent={len(d.get('recent_invoices', []))}")
else:
    lf("dashboard/stats", f"{r.status_code}")

print(f"\nPassed: {len(results['passed'])} Failed: {len(results['failed'])}")
for f in results["failed"]: print(" -", f)
