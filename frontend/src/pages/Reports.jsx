import { useEffect, useState } from "react";
import api, { inr } from "@/lib/api";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Download } from "@phosphor-icons/react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";

const exportCSV = (rows, filename) => {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => JSON.stringify(r[h] ?? "")).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};

export default function Reports() {
  const [period, setPeriod] = useState("daily");
  const [sales, setSales] = useState([]);
  const [top, setTop] = useState([]);
  const [pay, setPay] = useState([]);
  const [gst, setGst] = useState(null);
  const [inventory, setInventory] = useState([]);

  useEffect(() => { api.get("/reports/sales", { params: { period } }).then((r) => setSales(r.data)); }, [period]);
  useEffect(() => {
    api.get("/reports/top-customers").then((r) => setTop(r.data));
    api.get("/reports/payment-summary").then((r) => setPay(r.data));
    api.get("/reports/gst").then((r) => setGst(r.data));
    api.get("/inventory").then((r) => setInventory(r.data));
  }, []);

  return (
    <div className="space-y-8" data-testid="reports-page">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500">Insights</div>
        <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">Reports</h1>
      </div>

      <div className="bg-panel border border-gray-200 rounded-sm p-5">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="font-ui font-semibold">Sales</div>
          <div className="flex gap-2">
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger data-testid="period-select" className="w-32 h-9 rounded-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{["daily","weekly","monthly","yearly"].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="outline" onClick={() => exportCSV(sales, `sales-${period}.csv`)} className="rounded-sm h-9"><Download size={14} className="mr-1" />CSV</Button>
          </div>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={sales}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
              <XAxis dataKey="period" stroke="#8A8A8A" fontSize={11} />
              <YAxis stroke="#8A8A8A" fontSize={11} />
              <Tooltip formatter={(v) => inr(v)} contentStyle={{ borderRadius: 2, border: "1px solid #E5E5E5" }} />
              <Bar dataKey="total" fill="#B49354" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-panel border border-gray-200 rounded-sm p-5">
          <div className="flex justify-between items-center mb-3"><div className="font-ui font-semibold">Top Customers</div>
            <Button variant="outline" onClick={() => exportCSV(top, "top-customers.csv")} className="rounded-sm h-8"><Download size={12} className="mr-1" />CSV</Button>
          </div>
          <div className="divide-y divide-gray-100">
            {top.length === 0 && <div className="text-sm text-gray-500 py-6 text-center">No data</div>}
            {top.map((c) => (
              <div key={c.id} className="py-2 flex justify-between text-sm">
                <span>{c.name}<span className="text-xs text-gray-500 ml-2">{c.mobile}</span></span>
                <span className="tab-nums font-medium">{inr(c.total_purchases)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-panel border border-gray-200 rounded-sm p-5">
          <div className="font-ui font-semibold mb-3">Payment Method Summary</div>
          <div className="divide-y divide-gray-100">
            {pay.length === 0 && <div className="text-sm text-gray-500 py-6 text-center">No data</div>}
            {pay.map((p) => (
              <div key={p.method} className="py-2 flex justify-between text-sm">
                <span>{p.method}</span><span className="tab-nums font-medium">{inr(p.total)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-panel border border-gray-200 rounded-sm p-5">
          <div className="font-ui font-semibold mb-3">GST Summary</div>
          {gst ? (
            <div className="space-y-2 text-sm">
              <Row k="Taxable Value" v={inr(gst.taxable)} />
              <Row k="CGST Collected" v={inr(gst.cgst)} />
              <Row k="SGST Collected" v={inr(gst.sgst)} />
              <div className="border-t border-gray-200 pt-2 flex justify-between font-semibold"><span>Total Tax</span><span className="tab-nums">{inr(gst.total_tax)}</span></div>
            </div>
          ) : <div className="text-sm text-gray-500">Loading…</div>}
        </div>

        <div className="bg-panel border border-gray-200 rounded-sm p-5">
          <div className="flex justify-between items-center mb-3"><div className="font-ui font-semibold">Inventory Valuation</div>
            <Button variant="outline" onClick={() => exportCSV(inventory.map((i) => ({ sku: i.sku, name: i.name, qty: i.stock_qty, price: i.selling_price, value: i.selling_price * i.stock_qty })), "inventory.csv")} className="rounded-sm h-8"><Download size={12} className="mr-1" />CSV</Button>
          </div>
          <div className="space-y-2 text-sm">
            <Row k="Total Items" v={inventory.reduce((s, i) => s + i.stock_qty, 0)} />
            <Row k="Total Value" v={inr(inventory.reduce((s, i) => s + i.selling_price * i.stock_qty, 0))} />
            <Row k="Low Stock Items" v={inventory.filter((i) => i.stock_qty <= i.low_stock_threshold).length} />
          </div>
        </div>
      </div>
    </div>
  );
}

const Row = ({ k, v }) => <div className="flex justify-between"><span className="text-gray-600">{k}</span><span className="tab-nums font-medium">{v}</span></div>;
