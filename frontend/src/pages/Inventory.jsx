import { useEffect, useRef, useState } from "react";
import api, { inr } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { MagnifyingGlass, Plus, PencilSimple, Trash, Barcode } from "@phosphor-icons/react";
import { toast } from "sonner";
import JsBarcode from "jsbarcode";

const empty = {
  name: "", sku: "", barcode: "", category: "Gold", purity: "22K", hsn_code: "7113",
  hallmark: "", gross_weight: 0, net_weight: 0, stone_weight: 0, pieces: 1,
  purchase_cost: 0, selling_price: 0, making_charges: 0, stone_charges: 0,
  stock_qty: 1, low_stock_threshold: 2, image: "", notes: ""
};

function BarcodeSvg({ value }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && value) {
      try { JsBarcode(ref.current, value, { format: "CODE128", width: 1.5, height: 40, fontSize: 10, margin: 0 }); }
      catch (e) { console.warn("barcode render failed", e); }
    }
  }, [value]);
  return <svg ref={ref} />;
}

export default function Inventory() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(empty);
  const [open, setOpen] = useState(false);

  const load = async () => {
    const { data } = await api.get("/inventory", { params: { q: q || undefined, category: cat } });
    setItems(data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [q, cat]);

  const save = async () => {
    try {
      if (edit) await api.put(`/inventory/${edit.id}`, { ...form, id: edit.id });
      else await api.post("/inventory", form);
      toast.success(edit ? "Item updated" : "Item added");
      setOpen(false); setEdit(null); setForm(empty); load();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  const del = async (id) => {
    if (!window.confirm("Delete this item?")) return;
    try { await api.delete(`/inventory/${id}`); toast.success("Deleted"); load(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  const onImage = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => setForm((s) => ({ ...s, image: r.result }));
    r.readAsDataURL(f);
  };

  return (
    <div className="space-y-6" data-testid="inventory-page">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500">Catalogue</div>
          <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">Inventory</h1>
        </div>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setEdit(null); setForm(empty); } }}>
          <DialogTrigger asChild>
            <Button data-testid="add-item-btn" className="bg-gold hover:bg-[#9C7E45] text-white h-11 rounded-sm font-ui text-xs uppercase tracking-wider"><Plus size={14} className="mr-1" />Add Item</Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle className="font-serif text-2xl">{edit ? "Edit Item" : "New Inventory Item"}</DialogTitle></DialogHeader>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Item Name"><Input data-testid="form-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="SKU"><Input data-testid="form-sku" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></Field>
              <Field label="Category">
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger data-testid="form-category"><SelectValue /></SelectTrigger>
                  <SelectContent>{["Gold","Silver","Diamond","Platinum","Other"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Purity">
                <Select value={form.purity} onValueChange={(v) => setForm({ ...form, purity: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{["24K","22K","18K","14K","Custom"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="HSN Code"><Input value={form.hsn_code} onChange={(e) => setForm({ ...form, hsn_code: e.target.value })} /></Field>
              <Field label="Hallmark No."><Input value={form.hallmark} onChange={(e) => setForm({ ...form, hallmark: e.target.value })} /></Field>
              <Field label="Gross Weight (g)"><Input type="number" step="0.001" value={form.gross_weight} onChange={(e) => setForm({ ...form, gross_weight: Number(e.target.value) })} /></Field>
              <Field label="Net Weight (g)"><Input type="number" step="0.001" value={form.net_weight} onChange={(e) => setForm({ ...form, net_weight: Number(e.target.value) })} /></Field>
              <Field label="Stone Weight (g)"><Input type="number" step="0.001" value={form.stone_weight} onChange={(e) => setForm({ ...form, stone_weight: Number(e.target.value) })} /></Field>
              <Field label="Pieces"><Input type="number" value={form.pieces} onChange={(e) => setForm({ ...form, pieces: Number(e.target.value) })} /></Field>
              <Field label="Purchase Cost"><Input type="number" value={form.purchase_cost} onChange={(e) => setForm({ ...form, purchase_cost: Number(e.target.value) })} /></Field>
              <Field label="Selling Price"><Input type="number" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: Number(e.target.value) })} /></Field>
              <Field label="Making Charges"><Input type="number" value={form.making_charges} onChange={(e) => setForm({ ...form, making_charges: Number(e.target.value) })} /></Field>
              <Field label="Stone Charges"><Input type="number" value={form.stone_charges} onChange={(e) => setForm({ ...form, stone_charges: Number(e.target.value) })} /></Field>
              <Field label="Stock Qty"><Input data-testid="form-stock" type="number" value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: Number(e.target.value) })} /></Field>
              <Field label="Low Stock Alert at"><Input type="number" value={form.low_stock_threshold} onChange={(e) => setForm({ ...form, low_stock_threshold: Number(e.target.value) })} /></Field>
              <Field label="Image"><Input type="file" accept="image/*" onChange={onImage} /></Field>
              {form.image && <img src={form.image} alt="preview" className="h-20 w-20 object-cover border" />}
              <div className="sm:col-span-2"><Field label="Notes"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field></div>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setOpen(false)} className="rounded-sm">Cancel</Button>
              <Button data-testid="save-item-btn" onClick={save} className="bg-gold hover:bg-[#9C7E45] text-white rounded-sm">Save</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input data-testid="inventory-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, SKU, barcode…" className="pl-10 rounded-sm h-11 bg-panel" />
        </div>
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger data-testid="inventory-filter" className="w-40 h-11 rounded-sm bg-panel"><SelectValue /></SelectTrigger>
          <SelectContent>{["All","Gold","Silver","Diamond","Platinum","Other"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <div className="bg-panel border border-gray-200 overflow-x-auto rounded-sm">
        <table className="w-full text-sm">
          <thead className="text-left bg-gray-50 border-b border-gray-200">
            <tr className="text-[10px] uppercase tracking-[0.15em] text-gray-500">
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Net Wt</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3">Barcode</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan="7" className="text-center py-10 text-gray-500">No items yet — add your first inventory item.</td></tr>}
            {items.map((it) => (
              <tr key={it.id} className="border-b border-gray-100 hover:bg-gray-50" data-testid={`item-row-${it.sku}`}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {it.image ? <img src={it.image} alt="" className="w-10 h-10 object-cover border" /> : <div className="w-10 h-10 bg-gray-100 grid place-items-center text-gold"><Barcode size={16} /></div>}
                    <div>
                      <div className="font-medium">{it.name}</div>
                      <div className="text-xs text-gray-500">{it.sku} · {it.purity}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">{it.category}</td>
                <td className="px-4 py-3 text-right tab-nums">{it.net_weight} g</td>
                <td className={`px-4 py-3 text-right tab-nums font-medium ${it.stock_qty <= it.low_stock_threshold ? "text-ruby" : ""}`}>{it.stock_qty}</td>
                <td className="px-4 py-3 text-right tab-nums">{inr(it.selling_price)}</td>
                <td className="px-4 py-3"><BarcodeSvg value={it.barcode || it.sku} /></td>
                <td className="px-4 py-3 text-right">
                  <button data-testid={`edit-${it.sku}`} onClick={() => { setEdit(it); setForm(it); setOpen(true); }} className="p-1.5 hover:bg-gray-100 mr-1"><PencilSimple size={14} /></button>
                  <button data-testid={`delete-${it.sku}`} onClick={() => del(it.id)} className="p-1.5 hover:bg-red-50 text-ruby"><Trash size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const Field = ({ label, children }) => (
  <div>
    <Label className="text-[11px] uppercase tracking-[0.15em] text-gray-500">{label}</Label>
    <div className="mt-1.5">{children}</div>
  </div>
);
