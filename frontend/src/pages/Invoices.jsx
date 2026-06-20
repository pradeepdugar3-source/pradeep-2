import { useEffect, useState } from "react";
import api, { inr } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { useNavigate } from "react-router-dom";
import { MagnifyingGlass, Printer, Eye } from "@phosphor-icons/react";

export default function Invoices() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const nav = useNavigate();

  const load = async () => {
    const { data } = await api.get("/invoices", { params: { q: q || undefined } });
    setList(data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [q]);

  return (
    <div className="space-y-6" data-testid="invoices-page">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500">History</div>
          <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">Invoices</h1>
        </div>
        <button onClick={() => nav("/billing")} className="bg-gold hover:bg-[#9C7E45] text-white px-5 h-11 rounded-sm text-xs uppercase tracking-wider">+ New Invoice</button>
      </div>
      <div className="relative max-w-md">
        <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <Input data-testid="invoice-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search invoice no., customer, mobile…" className="pl-10 rounded-sm h-11 bg-panel" />
      </div>
      <div className="bg-panel border border-gray-200 rounded-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr className="text-left text-[10px] uppercase tracking-[0.15em] text-gray-500">
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Balance</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan="6" className="text-center py-10 text-gray-500">No invoices yet</td></tr>}
            {list.map((i) => (
              <tr key={i.id} className="border-b border-gray-100 hover:bg-gray-50" data-testid={`inv-row-${i.invoice_number}`}>
                <td className="px-4 py-3 font-medium tab-nums">{i.invoice_number}</td>
                <td className="px-4 py-3">{new Date(i.created_at).toLocaleDateString("en-IN")}</td>
                <td className="px-4 py-3">{i.customer_name} <span className="text-xs text-gray-500">{i.customer_mobile}</span></td>
                <td className="px-4 py-3 text-right tab-nums">{inr(i.grand_total)}</td>
                <td className={`px-4 py-3 text-right tab-nums ${i.balance > 0.01 ? "text-ruby" : "text-emerald-dark"}`}>{inr(i.balance)}</td>
                <td className="px-4 py-3 text-right">
                  <button data-testid={`view-${i.invoice_number}`} onClick={() => nav(`/invoices/${i.id}`)} className="p-1.5 hover:bg-gray-100 mr-1"><Eye size={14} /></button>
                  <button onClick={() => nav(`/invoices/${i.id}`)} className="p-1.5 hover:bg-gray-100"><Printer size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
