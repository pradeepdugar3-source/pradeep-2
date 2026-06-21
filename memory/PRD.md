# BM Jewellers — Billing & Inventory PRD

## Original Problem Statement
Build a modern, responsive jewellery billing and inventory management web app for an Indian jewellery store "BM Jewellers". Features: User Auth (Admin/Staff JWT roles), Dashboard (sales/inventory KPIs), Inventory CRUD with categories Gold/Silver/Diamond/Platinum and purity 24K/22K/18K/14K, barcode generation, Customer management, Daily Metal Rates (Gold 24K/22K/18K + Silver), Billing/Invoice creation with GST calculations (CGST+SGST), multi-item, multiple payments, Old Gold Exchange, Reports (sales/top customers/payment/GST), Settings (store info, staff users). Indian GST-compliant invoice layout, mobile-friendly.

## Architecture
- **Frontend**: React 19 (JS) + Tailwind + Shadcn UI + Phosphor icons + Recharts + JsBarcode
- **Backend**: FastAPI + Motor (MongoDB async)
- **Auth**: JWT (Bearer + httpOnly cookie); admin auto-seeded on startup
- **DB**: MongoDB (DB_NAME=bm_jewellers)
- **Design**: Luxury Light theme (Playfair Display headings, Manrope UI, IBM Plex body, gold #B49354 accent on off-white #FDFBF7, dark sidebar)

## User Personas
- **Admin (Owner/Manager)**: Manages inventory, rates, settings, staff accounts, can delete records
- **Staff (Counter)**: Creates invoices, views inventory and rates, manages customers, records exchanges

## What's Implemented (2026-02-20)
- JWT auth with admin/staff roles, login, logout, /me, register (admin), list/delete users
- Dashboard with today/month sales, total invoices, inventory value, low stock alerts, recent transactions
- Inventory: CRUD, search, category filter, barcode rendering, image upload (base64), stock adjustment with audit log
- Customers: CRUD, search, purchase history, outstanding tracking
- Metal Rates: admin updates, current rate display, history
- Billing (POS): multi-item invoice with metal value, making (fixed/%), wastage (fixed/%), stone & other charges, discount, integrated Old Gold/Silver Exchange (metal type + weight + rate → auto amount, deducted from invoice total), CGST+SGST, split payments, customer picker, inventory picker, auto invoice number (PREFIX/YY/NNNNN)
- Invoices: list with search, detail view, print/PDF (server-side via ReportLab), WhatsApp & Email sharing, **Edit Invoice** (recalc totals, adjust inventory delta, modification timestamp), **Cancel Invoice** with reason (restores stock, voids exchange ledger entry)
- Exchange Ledger: read-only ledger view showing all in-invoice exchanges (Gold & Silver), totals, voided status when parent invoice is cancelled
- Reports: sales by daily/weekly/monthly/yearly with bar chart, top customers, payment summary, GST summary, inventory valuation; CSV export
- Settings: store info, logo upload, GSTIN, invoice prefix, tax rates, footer, terms, UPI QR upload, staff user management
- Server-side PDF generation (ReportLab) at GET /api/invoices/{id}/pdf, includes exchange line details

## Backlog (P1/P2)
- **P1**: Barcode scanner input integration (camera-based)
- **P1**: PDF generation server-side (jsPDF for downloadable invoices)
- **P1**: Twilio WhatsApp API / SendGrid email actual delivery (currently deep-link only)
- **P2**: Inventory audit log UI page
- **P2**: Bulk import (CSV) for inventory & customers
- **P2**: Multi-store, multi-user activity log
- **P2**: Backup/restore endpoints
- **P2**: Loyalty/membership tracking

## Test Credentials
- Admin: `admin@bmjewellers.com` / `admin123`
