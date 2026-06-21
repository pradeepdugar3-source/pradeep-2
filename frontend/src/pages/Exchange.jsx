import { useEffect, useState } from "react";
import api, { inr, num } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { useNavigate } from "react-router-dom";

export default function Exchange() {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState("");
  const nav = useNavigate();

  useEffect(() => { api.get("/exchange-ledger").then((r) => setRows(r.data)); }, []);

  const filtered = rows.filter((r) => !q || (r.customer_name || "").toLowerCase().includes(q.toLowerCase()) || (r.invoice_number || "").includes(q));
  const totals = filtered.reduce((a, r) => ({ gold: a.gold + (r.metal === "Gold" ? r.amount : 0), silver: a.silver + (r.metal === "Silver" ? r.amount : 0), weight: a.weight + (r.weight || 0) }), { gold: 0, silver: 0, weight: 0 });

  return (
    <div className="space-y-6" data-testid="exchange-page">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500">Reclaim</div>
        <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">Old Gold / Silver Exchange Ledger</h1>
        <p className="text-sm text-gray-500 mt-2">Exchange entries are now captured directly while creating an invoice. This ledger shows all such transactions.</p>
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <Stat label="Total Gold Exchange" value={inr(totals.gold)} />
        <Stat label="Total Silver Exchange" value={inr(totals.silver)} />
        <Stat label="Total Weight" value={`${num(totals.weight, 3)} g`} />
      </div>

      <div className="relative max-w-md">
        <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer or invoice no." className="pl-10 rounded-sm h-11 bg-panel" />
      </div>

      <div className="bg-panel border border-gray-200 rounded-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr className="text-left text-[10px] uppercase tracking-[0.15em] text-gray-500">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Metal</th>
              <th className="px-4 py-3 text-right">Weight</th>
              <th className="px-4 py-3 text-right">Rate / g</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan="8" className="text-center py-10 text-gray-500">No exchange entries yet. Add one while creating an invoice.</td></tr>}
            {filtered.map((r) => (
              <tr key={r.id} className={`border-b border-gray-100 hover:bg-gray-50 ${!r.active ? "opacity-50" : ""}`}>
                <td className="px-4 py-3">{new Date(r.date).toLocaleDateString("en-IN")}</td>
                <td className="px-4 py-3 tab-nums text-gold cursor-pointer" onClick={() => nav(`/invoices/${r.invoice_id}`)}>{r.invoice_number}</td>
                <td className="px-4 py-3">{r.customer_name}</td>
                <td className="px-4 py-3">{r.metal}</td>
                <td className="px-4 py-3 text-right tab-nums">{num(r.weight, 3)} g</td>
                <td className="px-4 py-3 text-right tab-nums">{inr(r.rate_per_gram)}</td>
                <td className="px-4 py-3 text-right tab-nums font-medium text-emerald-dark">{inr(r.amount)}</td>
                <td className="px-4 py-3">{r.active ? <span className="text-xs text-emerald-dark">Active</span> : <span className="text-xs text-ruby">Voided</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const Stat = ({ label, value }) => (
  <div className="bg-panel border border-gray-200 p-4 rounded-sm">
    <div className="text-[10px] uppercase tracking-[0.2em] text-gray-500">{label}</div>
    <div className="mt-2 font-serif text-2xl tab-nums text-charcoal">{value}</div>
  </div>
);
