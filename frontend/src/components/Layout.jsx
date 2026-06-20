import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import {
  House, Package, Users, CurrencyInr, Receipt, ArrowsLeftRight,
  ChartBar, Gear, SignOut, List as ListIcon, X
} from "@phosphor-icons/react";
import { useState } from "react";

const navItems = [
  { to: "/", label: "Dashboard", icon: House, end: true },
  { to: "/billing", label: "New Invoice", icon: Receipt },
  { to: "/inventory", label: "Inventory", icon: Package },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/rates", label: "Metal Rates", icon: CurrencyInr },
  { to: "/invoices", label: "Invoices", icon: Receipt },
  { to: "/exchange", label: "Old Gold Exchange", icon: ArrowsLeftRight },
  { to: "/reports", label: "Reports", icon: ChartBar },
  { to: "/settings", label: "Settings", icon: Gear, adminOnly: true },
];

function SidebarContent({ user, onLogout, onClose }) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-6 border-b border-white/10">
        <div className="font-serif text-2xl text-white tracking-tight">BM Jewellers</div>
        <div className="text-[10px] uppercase tracking-[0.25em] text-gold mt-1">Billing &amp; Inventory</div>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((it) => {
          if (it.adminOnly && user?.role !== "admin") return null;
          const Icon = it.icon;
          return (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              onClick={onClose}
              data-testid={`nav-${it.label.toLowerCase().replace(/\s+/g, "-")}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 text-sm font-ui transition-colors ${
                  isActive
                    ? "bg-white/5 text-gold border-l-2 border-gold"
                    : "text-white/70 hover:text-white hover:bg-white/5 border-l-2 border-transparent"
                }`
              }
            >
              <Icon size={18} weight="regular" />
              <span>{it.label}</span>
            </NavLink>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="text-xs text-white/60 font-ui">{user?.name}</div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-gold mb-3">{user?.role}</div>
        <button
          data-testid="logout-button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs uppercase tracking-wider bg-white/5 hover:bg-white/10 text-white border border-white/10"
        >
          <SignOut size={14} /> Sign out
        </button>
      </div>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const handleLogout = async () => { await logout(); nav("/login"); };

  return (
    <div className="min-h-screen bg-app flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 bg-sidebar fixed inset-y-0 left-0 z-30">
        <SidebarContent user={user} onLogout={handleLogout} onClose={() => setOpen(false)} />
      </aside>

      {/* Mobile sidebar overlay */}
      {open && (
        <div className="md:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-sidebar">
            <SidebarContent user={user} onLogout={handleLogout} onClose={() => setOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 md:ml-64 lg:ml-72 min-w-0">
        {/* Mobile top bar */}
        <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-panel">
          <button data-testid="mobile-menu-btn" onClick={() => setOpen(true)} className="p-2">
            {open ? <X size={20} /> : <ListIcon size={20} />}
          </button>
          <div className="font-serif text-lg">BM Jewellers</div>
          <div className="w-8" />
        </div>
        <main className="px-4 sm:px-6 lg:px-10 py-6 lg:py-8 max-w-[1500px]">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
