import { useEffect, useMemo, useState } from "react";
import api, { inr } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Trash, Receipt as ReceiptIcon, MagnifyingGlass } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useNavigate, useParams } from "react-router-dom";

const emptyItem = () => ({
  uid: (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : `it-${Date.now()}-${Math.random()}`,
  item_id: null, name: "", category: "Gold", purity: "22K", hsn_code: "7113",
  gross_weight: 0, net_weight: 0, stone_weight: 0, pieces: 1, rate_per_gram: 0,
  making_type: "percent", making_value: 10, wastage_type: "percent", wastage_value: 0,
  stone_charges: 0, other_charges: 0,
});

function calcItem(it) {
  const metal_value = (Number(it.net_weight) || 0) * (Number(it.rate_per_gram) || 0);
  const making_amount = it.making_type === "fixed" ? Number(it.making_value || 0) : metal_value * (Number(it.making_value || 0) / 100);
  const wastage_amount = it.wastage_type === "fixed" ? Number(it.wastage_value || 0) : metal_value * (Number(it.wastage_value || 0) / 100);
  const line_total = metal_value + making_amount + wastage_amount + Number(it.stone_charges || 0) + Number(it.other_charges || 0);
  return { ...it, metal_value, making_amount, wastage_amount, line_total };
}

export default function Billing() {
  const nav = useNavigate();
  const { id: editId } = useParams();
  const [rates, setRates] = useState({ gold_24k: 0, gold_22k: 0, gold_18k: 0, silver: 0 });
  const [customers, setCustomers] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [custQ, setCustQ] = useState("");
  const [customer, setCustomer] = useState({ id: null, name: "", mobile: "", address: "", gst_number: "" });
  const [items, setItems] = useState([calcItem(emptyItem())]);
  const [discount, setDiscount] = useState(0);
  const [exchangeMetal, setExchangeMetal] = useState("Gold");
  const [exchangeWeight, setExchangeWeight] = useState(0);
  const [exchangeRate, setExchangeRate] = useState(0);
  const [payments, setPayments] = useState([{ method: "Cash", amount: 0 }]);
  const [notes, setNotes] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerIdx, setPickerIdx] = useState(0);
  const [pickerQ, setPickerQ] = useState("");
  const [settings, setSettings] = useState({ cgst_rate: 1.5, sgst_rate: 1.5 });

  const exchangeValue = (Number(exchangeWeight) || 0) * (Number(exchangeRate) || 0);

  useEffect(() => {
    api.get("/rates/current").then((r) => setRates(r.data));
    api.get("/customers").then((r) => setCustomers(r.data));
    api.get("/inventory").then((r) => setInventory(r.data));
    api.get("/settings").then((r) => setSettings(r.data));
    if (editId) {
      api.get(`/invoices/${editId}`).then((r) => {
        const v = r.data;
        setCustomer({ id: v.customer_id, name: v.customer_name, mobile: v.customer_mobile, address: v.customer_address, gst_number: v.customer_gst });
        setItems((v.items || []).map(calcItem));
        setDiscount(v.discount || 0);
        setExchangeMetal(v.exchange_metal || "Gold");
        setExchangeWeight(v.exchange_weight || 0);
        setExchangeRate(v.exchange_rate || 0);
        setPayments(v.payments?.length ? v.payments : [{ method: "Cash", amount: 0 }]);
        setNotes(v.notes || "");
      });
    }
  }, [editId]);

  const setItem = (i, patch) => {
    setItems((arr) => arr.map((it, idx) => (idx === i ? calcItem({ ...it, ...patch }) : it)));
  };

  const purityToRate = (purity, category) => {
    if (category === "Silver") return rates.silver;
    if (purity === "24K") return rates.gold_24k;
    if (purity === "22K") return rates.gold_22k;
    if (purity === "18K") return rates.gold_18k;
    return 0;
  };

  const addItem = () => setItems((a) => [...a, calcItem(emptyItem())]);
  const rmItem = (i) => setItems((a) => a.filter((_, idx) => idx !== i));

  const pickInventory = (idx) => { setPickerIdx(idx); setPickerOpen(true); setPickerQ(""); };
  const selectInventory = (inv) => {
    setItem(pickerIdx, {
      item_id: inv.id, name: inv.name, category: inv.category, purity: inv.purity, hsn_code: inv.hsn_code,
      gross_weight: inv.gross_weight, net_weight: inv.net_weight, stone_weight: inv.stone_weight, pieces: 1,
      rate_per_gram: purityToRate(inv.purity, inv.category),
      stone_charges: inv.stone_charges || 0,
      making_type: "fixed", making_value: inv.making_charges || 0,
    });
    setPickerOpen(false);
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((s, it) => s + (it.line_total || 0), 0);
    const taxable = Math.max(0, subtotal - Number(discount || 0));
    const cgst = (taxable * Number(settings.cgst_rate || 0)) / 100;
    const sgst = (taxable * Number(settings.sgst_rate || 0)) / 100;
    const invoiceTotal = taxable + cgst + sgst;
    const grand = Math.max(0, invoiceTotal - Number(exchangeValue || 0));
    const paid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    return { subtotal, taxable, cgst, sgst, invoiceTotal, grand, paid, balance: grand - paid };
  }, [items, discount, exchangeValue, payments, settings]);

  const setPayment = (i, patch) => setPayments((arr) => arr.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  const save = async () => {
    if (!customer.name || !customer.mobile) { toast.error("Customer name & mobile required"); return; }
    if (items.length === 0 || items.every((it) => !it.name)) { toast.error("Add at least one item"); return; }
    try {
      // create customer if new
      let cust = customer;
      if (!cust.id) {
        const found = customers.find((c) => c.mobile === cust.mobile);
        if (found) cust = found;
        else {
          const { data } = await api.post("/customers", cust);
          cust = data;
        }
      }
      const payload = {
        invoice_number: "auto",
        customer_id: cust.id,
        customer_name: cust.name, customer_mobile: cust.mobile, customer_address: cust.address || "", customer_gst: cust.gst_number || "",
        items: items.filter((it) => it.name),
        subtotal: totals.subtotal, discount: Number(discount), taxable: totals.taxable,
        cgst_rate: Number(settings.cgst_rate), sgst_rate: Number(settings.sgst_rate),
        cgst: totals.cgst, sgst: totals.sgst,
        exchange_value: Number(exchangeValue), exchange_metal: exchangeMetal,
        exchange_weight: Number(exchangeWeight), exchange_rate: Number(exchangeRate),
        grand_total: totals.grand, payments, paid_amount: totals.paid, balance: totals.balance, notes,
      };
      const { data } = editId ? await api.put(`/invoices/${editId}`, payload) : await api.post("/invoices", payload);
      toast.success(`Invoice ${data.invoice_number} ${editId ? "updated" : "created"}`);
      nav(`/invoices/${data.id}`);
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  const filteredCust = customers.filter((c) => !custQ || c.name.toLowerCase().includes(custQ.toLowerCase()) || c.mobile.includes(custQ));
  const filteredInv = inventory.filter((i) => !pickerQ || i.name.toLowerCase().includes(pickerQ.toLowerCase()) || i.sku.toLowerCase().includes(pickerQ.toLowerCase()) || (i.barcode || "").includes(pickerQ));

  return (
    <div className="space-y-6" data-testid="billing-page">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500">Point of Sale</div>
        <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">{editId ? "Edit Invoice" : "New Invoice"}</h1>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Items */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-panel border border-gray-200 rounded-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="font-ui font-semibold">Items</div>
              <Button data-testid="add-line-btn" onClick={addItem} className="bg-charcoal text-white rounded-sm h-9 text-xs"><Plus size={14} className="mr-1" />Add Line</Button>
            </div>
            <div className="space-y-3">
              {items.map((it, idx) => (
                <div key={it.uid || idx} className="border border-gray-200 p-3 rounded-sm" data-testid={`line-${idx}`}>
                  <div className="grid sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-4">
                      <Label className="text-[10px] uppercase tracking-wider text-gray-500">Item</Label>
                      <div className="flex gap-1">
                        <Input value={it.name} onChange={(e) => setItem(idx, { name: e.target.value })} placeholder="Item name" className="rounded-sm" />
                        <Button type="button" onClick={() => pickInventory(idx)} variant="outline" className="rounded-sm shrink-0"><MagnifyingGlass size={14} /></Button>
                      </div>
                    </div>
                    <div className="sm:col-span-2"><Label className="text-[10px] uppercase text-gray-500">Purity</Label>
                      <Select value={it.purity} onValueChange={(v) => setItem(idx, { purity: v, rate_per_gram: purityToRate(v, it.category) })}>
                        <SelectTrigger className="rounded-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>{["24K","22K","18K","14K","Custom"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="sm:col-span-2"><Label className="text-[10px] uppercase text-gray-500">Net Wt (g)</Label><Input type="number" step="0.001" value={it.net_weight} onChange={(e) => setItem(idx, { net_weight: Number(e.target.value) })} className="rounded-sm tab-nums" /></div>
                    <div className="sm:col-span-2"><Label className="text-[10px] uppercase text-gray-500">Rate/g</Label><Input type="number" value={it.rate_per_gram} onChange={(e) => setItem(idx, { rate_per_gram: Number(e.target.value) })} className="rounded-sm tab-nums" /></div>
                    <div className="sm:col-span-2"><Label className="text-[10px] uppercase text-gray-500">Pieces</Label><Input type="number" value={it.pieces} onChange={(e) => setItem(idx, { pieces: Number(e.target.value) })} className="rounded-sm tab-nums" /></div>

                    <div className="sm:col-span-3"><Label className="text-[10px] uppercase text-gray-500">Making</Label>
                      <div className="flex gap-1">
                        <Select value={it.making_type} onValueChange={(v) => setItem(idx, { making_type: v })}>
                          <SelectTrigger className="rounded-sm w-20"><SelectValue /></SelectTrigger>
                          <SelectContent><SelectItem value="percent">%</SelectItem><SelectItem value="fixed">₹</SelectItem></SelectContent>
                        </Select>
                        <Input type="number" value={it.making_value} onChange={(e) => setItem(idx, { making_value: Number(e.target.value) })} className="rounded-sm tab-nums" />
                      </div>
                    </div>
                    <div className="sm:col-span-3"><Label className="text-[10px] uppercase text-gray-500">Wastage</Label>
                      <div className="flex gap-1">
                        <Select value={it.wastage_type} onValueChange={(v) => setItem(idx, { wastage_type: v })}>
                          <SelectTrigger className="rounded-sm w-20"><SelectValue /></SelectTrigger>
                          <SelectContent><SelectItem value="percent">%</SelectItem><SelectItem value="fixed">₹</SelectItem></SelectContent>
                        </Select>
                        <Input type="number" value={it.wastage_value} onChange={(e) => setItem(idx, { wastage_value: Number(e.target.value) })} className="rounded-sm tab-nums" />
                      </div>
                    </div>
                    <div className="sm:col-span-2"><Label className="text-[10px] uppercase text-gray-500">Stone ₹</Label><Input type="number" value={it.stone_charges} onChange={(e) => setItem(idx, { stone_charges: Number(e.target.value) })} className="rounded-sm tab-nums" /></div>
                    <div className="sm:col-span-2"><Label className="text-[10px] uppercase text-gray-500">Other ₹</Label><Input type="number" value={it.other_charges} onChange={(e) => setItem(idx, { other_charges: Number(e.target.value) })} className="rounded-sm tab-nums" /></div>
                    <div className="sm:col-span-2 flex items-end justify-end gap-2">
                      <div className="text-right">
                        <div className="text-[10px] uppercase text-gray-500">Total</div>
                        <div className="font-medium tab-nums">{inr(it.line_total)}</div>
                      </div>
                      <button onClick={() => rmItem(idx)} className="p-2 text-ruby hover:bg-red-50 self-end"><Trash size={14} /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Customer */}
          <div className="bg-panel border border-gray-200 rounded-sm p-5">
            <div className="font-ui font-semibold mb-3">Customer</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="relative sm:col-span-2">
                <Label className="text-[10px] uppercase text-gray-500">Search existing</Label>
                <Input data-testid="cust-search-bill" value={custQ} onChange={(e) => setCustQ(e.target.value)} placeholder="Type name or mobile…" className="rounded-sm" />
                {custQ && filteredCust.length > 0 && (
                  <div className="absolute z-10 bg-white border border-gray-200 mt-1 max-h-48 overflow-y-auto w-full">
                    {filteredCust.slice(0, 8).map((c) => (
                      <div key={c.id} onClick={() => { setCustomer(c); setCustQ(""); }} className="px-3 py-2 hover:bg-gray-50 cursor-pointer text-sm">
                        <div className="font-medium">{c.name}</div>
                        <div className="text-xs text-gray-500">{c.mobile}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div><Label className="text-[10px] uppercase text-gray-500">Name</Label><Input data-testid="bill-cust-name" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value, id: null })} className="rounded-sm" /></div>
              <div><Label className="text-[10px] uppercase text-gray-500">Mobile</Label><Input data-testid="bill-cust-mobile" value={customer.mobile} onChange={(e) => setCustomer({ ...customer, mobile: e.target.value, id: null })} className="rounded-sm" /></div>
              <div className="sm:col-span-2"><Label className="text-[10px] uppercase text-gray-500">Address</Label><Input value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} className="rounded-sm" /></div>
              <div><Label className="text-[10px] uppercase text-gray-500">GST Number (Optional)</Label><Input value={customer.gst_number} onChange={(e) => setCustomer({ ...customer, gst_number: e.target.value })} className="rounded-sm" /></div>
            </div>
          </div>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-panel border border-gray-200 rounded-sm p-5">
            <div className="text-[11px] uppercase tracking-[0.2em] text-gray-500 mb-2">Live Rates · per gram</div>
            <div className="grid grid-cols-2 gap-2 text-sm tab-nums">
              <Rate label="24K" v={rates.gold_24k} />
              <Rate label="22K" v={rates.gold_22k} />
              <Rate label="18K" v={rates.gold_18k} />
              <Rate label="Silver" v={rates.silver} />
            </div>
          </div>

          <div className="bg-panel border border-gray-200 rounded-sm p-5 space-y-3 text-sm">
            <Row k="Subtotal" v={inr(totals.subtotal)} />
            <Row k="Discount">
              <Input data-testid="discount-input" type="number" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="h-8 w-28 text-right rounded-sm tab-nums" />
            </Row>
            <Row k="Taxable" v={inr(totals.taxable)} />
            <Row k={`CGST @ ${settings.cgst_rate}%`} v={inr(totals.cgst)} />
            <Row k={`SGST @ ${settings.sgst_rate}%`} v={inr(totals.sgst)} />
            <div className="border-t border-gray-200 pt-2 flex justify-between"><span className="font-ui font-semibold">Invoice Total</span><span className="tab-nums font-medium" data-testid="invoice-total">{inr(totals.invoiceTotal)}</span></div>
            <div className="flex justify-between text-ruby"><span>Less: Old {exchangeMetal} Exchange</span><span className="tab-nums">- {inr(exchangeValue)}</span></div>
            <div className="border-t border-gray-200 pt-3 flex justify-between items-baseline">
              <span className="font-ui font-semibold">Final Balance Payable</span>
              <span className="font-serif text-2xl text-charcoal tab-nums" data-testid="grand-total">{inr(totals.grand)}</span>
            </div>
          </div>

          {/* Exchange section */}
          <div className="bg-panel border border-gray-200 rounded-sm p-5" data-testid="exchange-section">
            <div className="font-ui font-semibold mb-2">Old Gold / Silver Exchange <span className="text-xs text-gray-500 font-normal">(optional)</span></div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label className="text-[10px] uppercase text-gray-500">Metal</Label>
                <Select value={exchangeMetal} onValueChange={(v) => { setExchangeMetal(v); setExchangeRate(v === "Silver" ? rates.silver : rates.gold_22k); }}>
                  <SelectTrigger data-testid="ex-metal" className="rounded-sm"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="Gold">Gold</SelectItem><SelectItem value="Silver">Silver</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label className="text-[10px] uppercase text-gray-500">Net Wt (g)</Label><Input data-testid="ex-weight" type="number" step="0.001" value={exchangeWeight} onChange={(e) => setExchangeWeight(Number(e.target.value))} className="rounded-sm tab-nums" /></div>
              <div><Label className="text-[10px] uppercase text-gray-500">Rate / g</Label><Input data-testid="ex-rate" type="number" value={exchangeRate} onChange={(e) => setExchangeRate(Number(e.target.value))} className="rounded-sm tab-nums" /></div>
              <div><Label className="text-[10px] uppercase text-gray-500">Exchange Amount</Label><div className="h-10 px-3 flex items-center bg-gray-50 border border-gray-200 rounded-sm tab-nums text-emerald-dark font-medium">{inr(exchangeValue)}</div></div>
            </div>
          </div>

          <div className="bg-panel border border-gray-200 rounded-sm p-5">
            <div className="font-ui font-semibold mb-2">Payments</div>
            <div className="space-y-2">
              {payments.map((p, i) => (
                <div key={p.uid || `pay-${i}`} className="flex gap-2">
                  <Select value={p.method} onValueChange={(v) => setPayment(i, { method: v })}>
                    <SelectTrigger className="rounded-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{["Cash","UPI","Card","Bank Transfer"].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input data-testid={`pay-amt-${i}`} type="number" value={p.amount} onChange={(e) => setPayment(i, { amount: Number(e.target.value) })} className="rounded-sm tab-nums" />
                  {payments.length > 1 && <button onClick={() => setPayments((a) => a.filter((_, idx) => idx !== i))} className="p-2 text-ruby"><Trash size={14} /></button>}
                </div>
              ))}
              <button onClick={() => setPayments((a) => [...a, { method: "UPI", amount: 0 }])} className="text-xs text-gold uppercase tracking-wider">+ Split Payment</button>
              <div className="flex justify-between pt-2 border-t border-gray-100 text-sm">
                <span>Paid</span><span className="tab-nums">{inr(totals.paid)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Balance</span><span className={`tab-nums font-semibold ${totals.balance > 0.01 ? "text-ruby" : "text-emerald-dark"}`}>{inr(totals.balance)}</span>
              </div>
            </div>
          </div>

          <Button data-testid="save-invoice-btn" onClick={save} className="w-full h-14 bg-gold hover:bg-[#9C7E45] text-white rounded-sm text-sm uppercase tracking-wider font-ui"><ReceiptIcon size={18} className="mr-2" />{editId ? "Update Invoice" : "Generate Invoice"}</Button>
        </aside>
      </div>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Pick Inventory Item</DialogTitle></DialogHeader>
          <Input autoFocus value={pickerQ} onChange={(e) => setPickerQ(e.target.value)} placeholder="Search by name, SKU or scan barcode…" className="rounded-sm" />
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 mt-2">
            {filteredInv.slice(0, 50).map((inv) => (
              <div key={inv.id} onClick={() => selectInventory(inv)} className="py-2 px-1 cursor-pointer hover:bg-gray-50 flex items-center justify-between">
                <div>
                  <div className="font-medium text-sm">{inv.name}</div>
                  <div className="text-xs text-gray-500">{inv.sku} · {inv.purity} · {inv.category}</div>
                </div>
                <div className="text-xs tab-nums">Stock: {inv.stock_qty}</div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const Row = ({ k, v, children }) => (
  <div className="flex justify-between items-center">
    <span className="text-gray-600">{k}</span>
    {children || <span className="tab-nums font-medium">{v}</span>}
  </div>
);
const Rate = ({ label, v }) => (
  <div className="border border-gray-100 p-2 rounded-sm">
    <div className="text-[10px] text-gray-500 uppercase">{label}</div>
    <div className="font-medium text-charcoal">{inr(v || 0)}</div>
  </div>
);
