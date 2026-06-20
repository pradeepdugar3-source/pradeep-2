import { useEffect, useState } from "react";
import api, { inr } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { MagnifyingGlass, Plus, PencilSimple, Trash } from "@phosphor-icons/react";
import { toast } from "sonner";

const empty = { name: "", mobile: "", address: "", gst_number: "", notes: "" };

export default function Customers() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(empty);
  const [history, setHistory] = useState(null);

  const load = async () => {
    const { data } = await api.get("/customers", { params: { q: q || undefined } });
    setList(data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [q]);

  const save = async () => {
    try {
      if (edit) await api.put(`/customers/${edit.id}`, { ...form, id: edit.id });
      else await api.post("/customers", form);
      toast.success("Saved"); setOpen(false); setEdit(null); setForm(empty); load();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  const del = async (id) => {
    if (!window.confirm("Delete?")) return;
    try { await api.delete(`/customers/${id}`); toast.success("Deleted"); load(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  const viewHistory = async (c) => {
    const { data } = await api.get(`/customers/${c.id}/history`);
    setHistory({ customer: c, invoices: data });
  };

  return (
    <div className="space-y-6" data-testid="customers-page">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500">Clientele</div>
          <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">Customers</h1>
        </div>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setEdit(null); setForm(empty); } }}>
          <DialogTrigger asChild>
            <Button data-testid="add-customer-btn" className="bg-gold hover:bg-[#9C7E45] text-white h-11 rounded-sm text-xs uppercase tracking-wider"><Plus size={14} className="mr-1" />Add Customer</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">{edit ? "Edit" : "New"} Customer</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Name</Label><Input data-testid="cust-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><Label>Mobile</Label><Input data-testid="cust-mobile" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></div>
              <div><Label>Address</Label><Textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
              <div><Label>GST Number</Label><Input value={form.gst_number} onChange={(e) => setForm({ ...form, gst_number: e.target.value })} /></div>
              <div><Label>Notes</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setOpen(false)} className="rounded-sm">Cancel</Button>
              <Button data-testid="save-cust-btn" onClick={save} className="bg-gold hover:bg-[#9C7E45] text-white rounded-sm">Save</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="relative">
        <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <Input data-testid="cust-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or mobile…" className="pl-10 rounded-sm h-11 bg-panel max-w-md" />
      </div>

      <div className="bg-panel border border-gray-200 overflow-x-auto rounded-sm">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr className="text-left text-[10px] uppercase tracking-[0.15em] text-gray-500">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Mobile</th>
              <th className="px-4 py-3 text-right">Total Purchases</th>
              <th className="px-4 py-3 text-right">Outstanding</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan="5" className="text-center py-10 text-gray-500">No customers yet.</td></tr>}
            {list.map((c) => (
              <tr key={c.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{c.name}</td>
                <td className="px-4 py-3 tab-nums">{c.mobile}</td>
                <td className="px-4 py-3 text-right tab-nums">{inr(c.total_purchases)}</td>
                <td className="px-4 py-3 text-right tab-nums text-ruby">{inr(c.outstanding)}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => viewHistory(c)} className="text-xs text-gold underline mr-3">History</button>
                  <button onClick={() => { setEdit(c); setForm(c); setOpen(true); }} className="p-1.5 hover:bg-gray-100 mr-1"><PencilSimple size={14} /></button>
                  <button onClick={() => del(c.id)} className="p-1.5 hover:bg-red-50 text-ruby"><Trash size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!history} onOpenChange={(v) => !v && setHistory(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle className="font-serif text-2xl">{history?.customer.name} — Purchase History</DialogTitle></DialogHeader>
          <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
            {history?.invoices.length === 0 && <div className="text-sm text-gray-500 py-6 text-center">No purchases yet</div>}
            {history?.invoices.map((i) => (
              <div key={i.id} className="py-3 flex justify-between text-sm">
                <div>
                  <div className="font-medium">{i.invoice_number}</div>
                  <div className="text-xs text-gray-500">{new Date(i.created_at).toLocaleDateString("en-IN")}</div>
                </div>
                <div className="tab-nums font-medium">{inr(i.grand_total)}</div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
