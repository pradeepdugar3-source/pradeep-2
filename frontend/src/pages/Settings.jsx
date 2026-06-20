import { useEffect, useState } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Trash } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function Settings() {
  const [s, setS] = useState(null);
  const [users, setUsers] = useState([]);
  const [open, setOpen] = useState(false);
  const [nu, setNu] = useState({ email: "", password: "", name: "", role: "staff" });

  const load = async () => {
    const [a, b] = await Promise.all([api.get("/settings"), api.get("/auth/users")]);
    setS(a.data); setUsers(b.data);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    try { await api.put("/settings", s); toast.success("Settings saved"); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  const onLogo = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => setS({ ...s, logo: r.result }); r.readAsDataURL(f);
  };
  const onQr = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => setS({ ...s, upi_qr: r.result }); r.readAsDataURL(f);
  };

  const addUser = async () => {
    try { await api.post("/auth/register", nu); toast.success("User created"); setOpen(false); setNu({ email: "", password: "", name: "", role: "staff" }); load(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  const delUser = async (id) => {
    if (!window.confirm("Delete user?")) return;
    try { await api.delete(`/auth/users/${id}`); toast.success("Deleted"); load(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  if (!s) return <div className="text-gray-500">Loading…</div>;

  return (
    <div className="space-y-8" data-testid="settings-page">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500">Configuration</div>
        <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">Settings</h1>
      </div>

      <div className="bg-panel border border-gray-200 rounded-sm p-6">
        <div className="font-ui font-semibold mb-4">Store Information</div>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Store Name"><Input data-testid="set-name" value={s.store_name} onChange={(e) => setS({ ...s, store_name: e.target.value })} className="rounded-sm" /></Field>
          <Field label="Phone"><Input value={s.phone} onChange={(e) => setS({ ...s, phone: e.target.value })} className="rounded-sm" /></Field>
          <div className="sm:col-span-2"><Field label="Address"><Textarea value={s.address} onChange={(e) => setS({ ...s, address: e.target.value })} /></Field></div>
          <Field label="GST Number"><Input value={s.gst_number} onChange={(e) => setS({ ...s, gst_number: e.target.value })} className="rounded-sm" /></Field>
          <Field label="Invoice Prefix"><Input value={s.invoice_prefix} onChange={(e) => setS({ ...s, invoice_prefix: e.target.value })} className="rounded-sm" /></Field>
          <Field label="CGST %"><Input type="number" step="0.01" value={s.cgst_rate} onChange={(e) => setS({ ...s, cgst_rate: Number(e.target.value) })} className="rounded-sm" /></Field>
          <Field label="SGST %"><Input type="number" step="0.01" value={s.sgst_rate} onChange={(e) => setS({ ...s, sgst_rate: Number(e.target.value) })} className="rounded-sm" /></Field>
          <Field label="Logo Upload"><Input type="file" accept="image/*" onChange={onLogo} className="rounded-sm" />{s.logo && <img src={s.logo} alt="logo" className="h-12 mt-2 border" />}</Field>
          <Field label="UPI QR Code"><Input type="file" accept="image/*" onChange={onQr} className="rounded-sm" />{s.upi_qr && <img src={s.upi_qr} alt="qr" className="h-20 mt-2 border" />}</Field>
          <div className="sm:col-span-2"><Field label="Footer Message"><Input value={s.footer_message} onChange={(e) => setS({ ...s, footer_message: e.target.value })} className="rounded-sm" /></Field></div>
          <div className="sm:col-span-2"><Field label="Terms & Conditions"><Textarea value={s.terms} onChange={(e) => setS({ ...s, terms: e.target.value })} /></Field></div>
        </div>
        <Button data-testid="save-settings-btn" onClick={save} className="mt-5 bg-gold hover:bg-[#9C7E45] text-white rounded-sm h-11 text-xs uppercase tracking-wider">Save Settings</Button>
      </div>

      <div className="bg-panel border border-gray-200 rounded-sm">
        <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <div className="font-ui font-semibold">Staff Accounts</div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button data-testid="add-user-btn" className="bg-charcoal text-white rounded-sm h-9"><Plus size={14} className="mr-1" />Add User</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New User</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Name</Label><Input value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} /></div>
                <div><Label>Email</Label><Input type="email" value={nu.email} onChange={(e) => setNu({ ...nu, email: e.target.value })} /></div>
                <div><Label>Password</Label><Input type="password" value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value })} /></div>
                <div><Label>Role</Label>
                  <Select value={nu.role} onValueChange={(v) => setNu({ ...nu, role: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="staff">Staff</SelectItem><SelectItem value="admin">Admin</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
              <Button data-testid="save-user-btn" onClick={addUser} className="bg-gold hover:bg-[#9C7E45] text-white rounded-sm">Create</Button>
            </DialogContent>
          </Dialog>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr className="text-left text-[10px] uppercase tracking-[0.15em] text-gray-500">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-gray-100">
                <td className="px-4 py-3">{u.name}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-sm ${u.role === "admin" ? "bg-gold/20 text-gold" : "bg-gray-100"}`}>{u.role}</span></td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => delUser(u.id)} className="p-1.5 hover:bg-red-50 text-ruby"><Trash size={14} /></button>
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
  <div><Label className="text-[11px] uppercase tracking-[0.15em] text-gray-500">{label}</Label><div className="mt-1.5">{children}</div></div>
);
