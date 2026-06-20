import { useEffect, useState } from "react";
import api, { inr } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function Rates() {
  const { user } = useAuth();
  const [current, setCurrent] = useState(null);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState({ gold_24k: 0, gold_22k: 0, gold_18k: 0, silver: 0 });

  const load = async () => {
    const [c, h] = await Promise.all([api.get("/rates/current"), api.get("/rates/history")]);
    setCurrent(c.data);
    setHistory(h.data);
    setForm({ gold_24k: c.data.gold_24k || 0, gold_22k: c.data.gold_22k || 0, gold_18k: c.data.gold_18k || 0, silver: c.data.silver || 0 });
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    try { await api.post("/rates", form); toast.success("Rates updated"); load(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  const isAdmin = user?.role === "admin";

  return (
    <div className="space-y-8" data-testid="rates-page">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500">Today</div>
        <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">Daily Metal Rates</h1>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-panel border border-gray-200 rounded-sm p-6">
          <div className="text-[11px] uppercase tracking-[0.2em] text-gray-500 mb-4">Current Rates · per gram</div>
          <div className="grid grid-cols-2 gap-4">
            <RateCard label="Gold 24K" value={current?.gold_24k} accent="text-gold" />
            <RateCard label="Gold 22K" value={current?.gold_22k} accent="text-gold" />
            <RateCard label="Gold 18K" value={current?.gold_18k} accent="text-gold" />
            <RateCard label="Silver" value={current?.silver} />
          </div>
          {current?.date && <div className="text-xs text-gray-400 mt-4">Last updated: {new Date(current.date).toLocaleString("en-IN")}</div>}
        </div>

        {isAdmin && (
          <div className="bg-panel border border-gray-200 rounded-sm p-6" data-testid="rate-update-card">
            <div className="text-[11px] uppercase tracking-[0.2em] text-gray-500 mb-4">Update Rates</div>
            <div className="grid grid-cols-2 gap-3">
              {["gold_24k","gold_22k","gold_18k","silver"].map((k) => (
                <div key={k}>
                  <Label className="text-xs">{k.replace("_"," ").toUpperCase()}</Label>
                  <Input data-testid={`rate-${k}`} type="number" value={form[k]} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} className="mt-1 rounded-sm" />
                </div>
              ))}
            </div>
            <Button data-testid="save-rates-btn" onClick={save} className="mt-4 bg-gold hover:bg-[#9C7E45] text-white rounded-sm h-11 w-full text-xs uppercase tracking-wider">Save New Rates</Button>
          </div>
        )}
      </div>

      <div className="bg-panel border border-gray-200 rounded-sm">
        <div className="px-5 py-4 border-b border-gray-200 font-ui font-semibold">Rate History</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-left text-[10px] uppercase tracking-[0.15em] text-gray-500">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">24K</th>
                <th className="px-4 py-3 text-right">22K</th>
                <th className="px-4 py-3 text-right">18K</th>
                <th className="px-4 py-3 text-right">Silver</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 && <tr><td colSpan="5" className="text-center py-8 text-gray-500">No history yet</td></tr>}
              {history.map((r) => (
                <tr key={r.id} className="border-b border-gray-100">
                  <td className="px-4 py-3">{new Date(r.date).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3 text-right tab-nums">{inr(r.gold_24k)}</td>
                  <td className="px-4 py-3 text-right tab-nums">{inr(r.gold_22k)}</td>
                  <td className="px-4 py-3 text-right tab-nums">{inr(r.gold_18k)}</td>
                  <td className="px-4 py-3 text-right tab-nums">{inr(r.silver)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const RateCard = ({ label, value, accent }) => (
  <div className="border border-gray-200 p-4 rounded-sm">
    <div className="text-[10px] uppercase tracking-[0.2em] text-gray-500">{label}</div>
    <div className={`mt-2 font-serif text-2xl tab-nums ${accent || "text-charcoal"}`}>{inr(value || 0)}</div>
  </div>
);
