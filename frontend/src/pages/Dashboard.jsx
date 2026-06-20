import { useEffect, useState } from "react";
import api, { inr } from "@/lib/api";
import { useNavigate } from "react-router-dom";
import { TrendUp, Receipt, Package, Warning, Coins, Calendar } from "@phosphor-icons/react";

const Stat = ({ label, value, icon: Icon, accent }) => (
  <div className="bg-panel border border-gray-200 p-5 rounded-sm" data-testid={`stat-${label.toLowerCase().replace(/\s/g, "-")}`}>
    <div className="flex items-start justify-between">
      <div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-ui">{label}</div>
        <div className={`mt-3 text-2xl font-serif tab-nums ${accent || "text-charcoal"}`}>{value}</div>
      </div>
      <div className="text-gold"><Icon size={22} weight="light" /></div>
    </div>
  </div>
);

export default function Dashboard() {
  const [s, setS] = useState(null);
  const nav = useNavigate();
  useEffect(() => {
    api.get("/dashboard/stats").then((r) => setS(r.data));
  }, []);
  if (!s) return <div className="text-gray-500">Loading…</div>;
  return (
    <div className="space-y-8" data-testid="dashboard-page">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500 font-ui">Overview</div>
          <h1 className="font-serif text-3xl sm:text-4xl text-charcoal mt-1">Dashboard</h1>
        </div>
        <button
          data-testid="quick-new-invoice"
          onClick={() => nav("/billing")}
          className="bg-gold hover:bg-[#9C7E45] text-white px-5 h-11 rounded-sm font-ui text-xs uppercase tracking-wider"
        >
          + New Invoice
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Today's Sales" value={inr(s.today_sales)} icon={TrendUp} accent="text-emerald-dark" />
        <Stat label="Monthly Sales" value={inr(s.month_sales)} icon={Calendar} />
        <Stat label="Total Invoices" value={s.total_invoices} icon={Receipt} />
        <Stat label="Inventory Value" value={inr(s.inventory_value)} icon={Coins} accent="text-gold" />
        <Stat label="Total Items in Stock" value={s.total_items} icon={Package} />
        <Stat label="Low Stock Alerts" value={s.low_stock_count} icon={Warning} accent={s.low_stock_count ? "text-ruby" : ""} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-panel border border-gray-200 p-5 rounded-sm" data-testid="recent-invoices-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-ui font-semibold text-charcoal">Recent Transactions</h3>
            <button onClick={() => nav("/invoices")} className="text-xs text-gold uppercase tracking-wider">View all</button>
          </div>
          <div className="divide-y divide-gray-100">
            {s.recent_invoices.length === 0 && <div className="text-sm text-gray-500 py-6 text-center">No invoices yet</div>}
            {s.recent_invoices.map((i) => (
              <div key={i.id} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium tab-nums">{i.invoice_number}</div>
                  <div className="text-xs text-gray-500">{i.customer_name}</div>
                </div>
                <div className="font-medium tab-nums text-charcoal">{inr(i.grand_total)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-panel border border-gray-200 p-5 rounded-sm" data-testid="low-stock-card">
          <h3 className="font-ui font-semibold text-charcoal mb-4">Low Stock Alerts</h3>
          <div className="divide-y divide-gray-100">
            {s.low_stock_items.length === 0 && <div className="text-sm text-gray-500 py-6 text-center">All good — stock levels healthy.</div>}
            {s.low_stock_items.map((it) => (
              <div key={it.id} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium">{it.name}</div>
                  <div className="text-xs text-gray-500">{it.sku} · {it.category}</div>
                </div>
                <div className="text-ruby font-semibold tab-nums">{it.stock_qty} left</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
