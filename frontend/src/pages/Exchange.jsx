import { useEffect, useState } from "react";
import api, { inr } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Printer } from "@phosphor-icons/react";
import { toast } from "sonner";

const empty = { customer_name: "", mobile: "", weight: 0, purity: "22K", rate_per_gram: 0, deduction_percent: 5, final_value: 0 };

export default function Exchange() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState(empty);
  const [rates, setRates] = useState({});

  const load = async () => {
    const [a, b] = await Promise.all([api.get("/exchanges"), api.get("/rates/current")]);
    setList(a.data); setRates(b.data);
    if (!form.rate_per_gram) setForm((s) => ({ ...s, rate_per_gram: b.data.gold_22k || 0 }));
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const fv = (Number(form.weight) || 0) * (Number(form.rate_per_gram) || 0) * (1 - Number(form.deduction_percent || 0) / 100);

  const save = async () => {
    try {
      await api.post("/exchanges", { ...form, final_value: fv });
      toast.success("Exchange recorded");
      setForm({ ...empty, rate_per_gram: rates.gold_22k || 0 });
      load();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  return (
    <div className="space-y-6" data-testid="exchange-page">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500">Reclaim</div>
        <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">Old Gold Exchange</h1>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 bg-panel border border-gray-200 p-5 rounded-sm space-y-3">
          <div className="font-ui font-semibold">New Entry</div>
          <div><Label className="text-xs">Customer Name</Label><Input data-testid="ex-name" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} className="rounded-sm" /></div>
          <div><Label className="text-xs">Mobile</Label><Input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="rounded-sm" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label className="text-xs">Weight (g)</Label><Input data-testid="ex-weight" type="number" step="0.001" value={form.weight} onChange={(e) => setForm({ ...form, weight: Number(e.target.value) })} className="rounded-sm tab-nums" /></div>
            <div><Label className="text-xs">Purity</Label>
              <Select value={form.purity} onValueChange={(v) => setForm({ ...form, purity: v })}>
                <SelectTrigger className="rounded-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{["24K","22K","18K","14K"].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label className="text-xs">Rate / g</Label><Input type="number" value={form.rate_per_gram} onChange={(e) => setForm({ ...form, rate_per_gram: Number(e.target.value) })} className="rounded-sm tab-nums" /></div>
            <div><Label className="text-xs">Deduction %</Label><Input type="number" value={form.deduction_percent} onChange={(e) => setForm({ ...form, deduction_percent: Number(e.target.value) })} className="rounded-sm tab-nums" /></div>
          </div>
          <div className="border-t border-gray-200 pt-3 flex justify-between items-baseline">
            <span className="text-xs uppercase tracking-wider text-gray-500">Final Value</span>
            <span data-testid="ex-final" className="font-serif text-2xl text-emerald-dark tab-nums">{inr(fv)}</span>
          </div>
          <Button data-testid="save-ex-btn" onClick={save} className="w-full bg-gold hover:bg-[#9C7E45] text-white rounded-sm h-11 text-xs uppercase tracking-wider">Save Exchange</Button>
        </div>

        <div className="lg:col-span-2 bg-panel border border-gray-200 rounded-sm overflow-x-auto">
          <div className="px-5 py-4 border-b border-gray-200 font-ui font-semibold">History</div>
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-left text-[10px] uppercase tracking-[0.15em] text-gray-500">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3 text-right">Weight</th>
                <th className="px-4 py-3">Purity</th>
                <th className="px-4 py-3 text-right">Final Value</th>
                <th className="px-4 py-3 text-right">Print</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan="6" className="text-center py-8 text-gray-500">No entries</td></tr>}
              {list.map((e) => (
                <tr key={e.id} className="border-b border-gray-100">
                  <td className="px-4 py-3">{new Date(e.created_at).toLocaleDateString("en-IN")}</td>
                  <td className="px-4 py-3">{e.customer_name} <span className="text-xs text-gray-500">{e.mobile}</span></td>
                  <td className="px-4 py-3 text-right tab-nums">{e.weight} g</td>
                  <td className="px-4 py-3">{e.purity}</td>
                  <td className="px-4 py-3 text-right tab-nums text-emerald-dark">{inr(e.final_value)}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => window.print()} className="p-1.5 hover:bg-gray-100"><Printer size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
