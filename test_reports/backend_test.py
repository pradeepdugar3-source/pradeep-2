"""Backend smoke test for BM Jewellers."""
import os
import sys
import json
import time
import requests

BASE = "https://ornament-plus.preview.emergentagent.com/api"
ADMIN_EMAIL = "admin@bmjewellers.com"
ADMIN_PASS = "admin123"

results = {"passed": [], "failed": []}

def log_pass(name, info=""):
    print(f"PASS: {name} {info}")
    results["passed"].append(name)

def log_fail(name, info=""):
    print(f"FAIL: {name} -> {info}")
    results["failed"].append({"area": name, "issue": info})


def req(method, path, token=None, **kw):
    headers = kw.pop("headers", {})
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return requests.request(method, BASE + path, headers=headers, timeout=20, **kw)


# 1. Auth login
r = req("POST", "/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS})
if r.status_code == 200 and r.json().get("token"):
    token = r.json()["token"]
    user = r.json().get("user", {})
    log_pass("auth/login", f"role={user.get('role')}")
else:
    log_fail("auth/login", f"{r.status_code} {r.text[:200]}")
    print(json.dumps(results)); sys.exit(1)

# 2. /auth/me
r = req("GET", "/auth/me", token=token)
if r.status_code == 200 and r.json().get("email") == ADMIN_EMAIL:
    log_pass("auth/me")
else:
    log_fail("auth/me", f"{r.status_code} {r.text[:200]}")

# 3. register staff
staff_email = f"staff_{int(time.time())}@bm.com"
r = req("POST", "/auth/register", token=token, json={
    "email": staff_email, "password": "staff123", "name": "Test Staff", "role": "staff"
})
if r.status_code in (200, 201):
    log_pass("auth/register staff")
else:
    log_fail("auth/register", f"{r.status_code} {r.text[:200]}")

# 4. list users
r = req("GET", "/auth/users", token=token)
if r.status_code == 200 and isinstance(r.json(), list):
    log_pass("auth/users", f"count={len(r.json())}")
else:
    log_fail("auth/users", f"{r.status_code} {r.text[:200]}")

# 5. Login as staff & RBAC
r = req("POST", "/auth/login", json={"email": staff_email, "password": "staff123"})
staff_token = r.json().get("token") if r.status_code == 200 else None
if staff_token:
    r2 = req("PUT", "/settings", token=staff_token, json={"store_name": "X"})
    if r2.status_code in (401, 403):
        log_pass("RBAC: staff blocked from PUT /settings", str(r2.status_code))
    else:
        log_fail("RBAC PUT /settings", f"{r2.status_code} {r2.text[:200]}")
else:
    log_fail("staff login", f"could not log in as staff")

# 6. Inventory CRUD
inv_payload = {
    "name": "Test Gold Ring", "category": "Gold", "purity": "22K",
    "weight_gross": 10.0, "weight_net": 9.5, "making_charge_type": "percent",
    "making_charge_value": 12.0, "stock_qty": 5
}
r = req("POST", "/inventory", token=token, json=inv_payload)
if r.status_code in (200, 201):
    item = r.json(); item_id = item.get("id")
    log_pass("inventory POST", f"id={item_id}")
else:
    log_fail("inventory POST", f"{r.status_code} {r.text[:300]}")
    item_id = None

if item_id:
    r = req("GET", f"/inventory?search=Test Gold", token=token)
    if r.status_code == 200 and any(i.get("id") == item_id for i in r.json()):
        log_pass("inventory GET search")
    else:
        log_fail("inventory GET search", f"{r.status_code} {r.text[:200]}")

    r = req("PUT", f"/inventory/{item_id}", token=token, json={"stock_qty": 10})
    if r.status_code == 200:
        log_pass("inventory PUT")
    else:
        log_fail("inventory PUT", f"{r.status_code} {r.text[:200]}")

    r = req("POST", f"/inventory/{item_id}/stock", token=token, json={"delta": -1})
    if r.status_code == 200 and r.json().get("stock_qty") == 9:
        log_pass("inventory stock delta")
    else:
        log_fail("inventory stock delta", f"{r.status_code} {r.text[:200]}")

# 7. Customers
cust_payload = {"name": "Test Customer", "phone": "9999900000", "email": "cust@x.com"}
r = req("POST", "/customers", token=token, json=cust_payload)
if r.status_code in (200, 201):
    cust = r.json(); cust_id = cust.get("id")
    log_pass("customers POST", f"id={cust_id}")
else:
    log_fail("customers POST", f"{r.status_code} {r.text[:300]}")
    cust_id = None

if cust_id:
    r = req("GET", "/customers?search=Test", token=token)
    if r.status_code == 200 and any(c.get("id") == cust_id for c in r.json()):
        log_pass("customers search")
    else:
        log_fail("customers search", f"{r.status_code} {r.text[:200]}")
    r = req("GET", f"/customers/{cust_id}/history", token=token)
    if r.status_code == 200:
        log_pass("customers history")
    else:
        log_fail("customers history", f"{r.status_code} {r.text[:200]}")

# 8. Rates
rate_payload = {"gold_24k": 7500.0, "gold_22k": 6900.0, "gold_18k": 5600.0, "silver": 95.0}
r = req("POST", "/rates", token=token, json=rate_payload)
if r.status_code in (200, 201):
    log_pass("rates POST")
else:
    log_fail("rates POST", f"{r.status_code} {r.text[:200]}")

r = req("GET", "/rates/current", token=token)
if r.status_code == 200 and r.json().get("gold_24k"):
    log_pass("rates GET current")
else:
    log_fail("rates current", f"{r.status_code} {r.text[:200]}")

# 9. Invoice
invoice_id = None
if item_id and cust_id:
    inv_body = {
        "customer_id": cust_id,
        "items": [{
            "inventory_id": item_id, "name": "Test Gold Ring",
            "category": "Gold", "purity": "22K",
            "weight_net": 9.5, "rate_per_gram": 6900.0,
            "making_charge_type": "percent", "making_charge_value": 12.0,
            "quantity": 1
        }],
        "payments": [{"method": "cash", "amount": 100000}],
        "gst_percent": 3.0
    }
    r = req("POST", "/invoices", token=token, json=inv_body)
    if r.status_code in (200, 201):
        inv = r.json(); invoice_id = inv.get("id")
        inv_num = inv.get("invoice_number", "")
        ok = inv_num.startswith("BMJ/")
        if ok:
            log_pass("invoice POST", f"num={inv_num}")
        else:
            log_fail("invoice POST number format", f"num={inv_num}")
    else:
        log_fail("invoice POST", f"{r.status_code} {r.text[:300]}")

r = req("GET", "/invoices", token=token)
if r.status_code == 200 and isinstance(r.json(), list):
    log_pass("invoices GET list", f"count={len(r.json())}")
else:
    log_fail("invoices GET", f"{r.status_code} {r.text[:200]}")

if invoice_id:
    r = req("GET", f"/invoices/{invoice_id}", token=token)
    if r.status_code == 200:
        log_pass("invoice GET by id")
    else:
        log_fail("invoice GET by id", f"{r.status_code}")

# 10. Exchanges
if cust_id:
    r = req("POST", "/exchanges", token=token, json={
        "customer_id": cust_id, "category": "Gold", "purity": "22K",
        "weight": 5.0, "rate_per_gram": 6500.0, "deduction_percent": 5.0
    })
    if r.status_code in (200, 201):
        log_pass("exchanges POST")
    else:
        log_fail("exchanges POST", f"{r.status_code} {r.text[:200]}")
r = req("GET", "/exchanges", token=token)
if r.status_code == 200:
    log_pass("exchanges GET")
else:
    log_fail("exchanges GET", f"{r.status_code}")

# 11. Settings
r = req("GET", "/settings", token=token)
if r.status_code == 200:
    log_pass("settings GET")
else:
    log_fail("settings GET", f"{r.status_code}")
r = req("PUT", "/settings", token=token, json={"store_name": "BM Jewellers"})
if r.status_code == 200:
    log_pass("settings PUT (admin)")
else:
    log_fail("settings PUT", f"{r.status_code} {r.text[:200]}")

# 12. Dashboard stats
r = req("GET", "/dashboard/stats", token=token)
if r.status_code == 200:
    d = r.json()
    keys = ["today_sales", "month_sales", "low_stock_items", "recent_invoices"]
    missing = [k for k in keys if k not in d]
    if not missing:
        log_pass("dashboard/stats", f"keys ok")
    else:
        log_fail("dashboard/stats missing keys", str(missing))
else:
    log_fail("dashboard/stats", f"{r.status_code}")

# 13. Reports
for p in ["/reports/sales?period=daily", "/reports/sales?period=monthly",
          "/reports/top-customers", "/reports/payment-summary", "/reports/gst"]:
    r = req("GET", p, token=token)
    if r.status_code == 200:
        log_pass(f"GET {p}")
    else:
        log_fail(f"GET {p}", f"{r.status_code} {r.text[:200]}")

# Cleanup: staff DELETE /inventory RBAC
if staff_token and item_id:
    r = req("DELETE", f"/inventory/{item_id}", token=staff_token)
    if r.status_code in (401, 403):
        log_pass("RBAC: staff blocked from DELETE inventory", str(r.status_code))
    else:
        log_fail("RBAC DELETE inventory", f"{r.status_code}")

if item_id:
    r = req("DELETE", f"/inventory/{item_id}", token=token)
    if r.status_code in (200, 204):
        log_pass("inventory DELETE (admin)")
    else:
        log_fail("inventory DELETE", f"{r.status_code} {r.text[:200]}")

print("\n=== SUMMARY ===")
print(f"Passed: {len(results['passed'])}")
print(f"Failed: {len(results['failed'])}")
for f in results["failed"]:
    print(f" - {f}")
