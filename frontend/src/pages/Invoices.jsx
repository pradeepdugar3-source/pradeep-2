import { useEffect, useState, useCallback } from "react";
import api, { inr } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useNavigate } from "react-router-dom";
import { MagnifyingGlass, PencilSimple, XCircle, Eye } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function Invoices() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const [cancelTarget, setCancelTarget] = useState(null);
  const [reason, setReason] = useState("");
  const nav = useNavigate();

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/invoices", { params: { q: q || undefined } });
      setList(data);
    } catch (e) { console.error("load invoices failed", e); }
  }, [q]);
  useEffect(() => { load(); }, [load]);

  const doCancel = async () => {
    if (!reason.trim()) { toast.error("Reason is required"); return; }
    try {
      await api.post(`/invoices/${cancelTarget.id}/cancel`, { reason });
      toast.success("Invoice cancelled & stock restored");
      setCancelTarget(null); setReason(""); load();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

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
              <th className="px-4 py-3 text-right">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan="6" className="text-center py-10 text-gray-500">No invoices yet</td></tr>}
            {list.map((i) => (
              <tr key={i.id} className={`border-b border-gray-100 hover:bg-gray-50 ${i.is_cancelled ? "opacity-60" : ""}`} data-testid={`inv-row-${i.invoice_number}`}>
                <td className="px-4 py-3 font-medium tab-nums">{i.invoice_number}{i.modified_at && <span className="ml-1 text-[10px] text-gray-400">·edited</span>}</td>
                <td className="px-4 py-3">{new Date(i.created_at).toLocaleDateString("en-IN")}</td>
                <td className="px-4 py-3">{i.customer_name} <span className="text-xs text-gray-500">{i.customer_mobile}</span></td>
                <td className="px-4 py-3 text-right tab-nums">{inr(i.grand_total)}</td>
                <td className="px-4 py-3 text-right">
                  {i.is_cancelled
                    ? <span className="text-xs px-2 py-0.5 bg-red-100 text-ruby rounded-sm uppercase tracking-wider">Cancelled</span>
                    : (i.balance > 0.01 ? <span className="text-xs text-ruby">Due {inr(i.balance)}</span> : <span className="text-xs text-emerald-dark">Paid</span>)}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button data-testid={`view-${i.invoice_number}`} onClick={() => nav(`/invoices/${i.id}`)} className="p-1.5 hover:bg-gray-100 mr-1" title="View"><Eye size={14} /></button>
                  {!i.is_cancelled && (
                    <>
                      <button onClick={() => nav(`/billing/${i.id}`)} className="p-1.5 hover:bg-gray-100 mr-1" title="Edit"><PencilSimple size={14} /></button>
                      <button onClick={() => setCancelTarget(i)} className="p-1.5 hover:bg-red-50 text-ruby" title="Cancel"><XCircle size={14} /></button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!cancelTarget} onOpenChange={(v) => !v && setCancelTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle className="font-serif text-2xl">Cancel Invoice {cancelTarget?.invoice_number}</DialogTitle></DialogHeader>
          <p className="text-sm text-gray-600">This will restore inventory stock. Please provide a reason.</p>
          <Textarea data-testid="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for cancellation…" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCancelTarget(null)} className="rounded-sm">Back</Button>
            <Button data-testid="confirm-cancel-btn" onClick={doCancel} className="bg-ruby text-white hover:bg-red-900 rounded-sm">Confirm Cancellation</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
