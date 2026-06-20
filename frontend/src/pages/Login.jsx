import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Crown } from "@phosphor-icons/react";

export default function Login() {
  const { user, login, error } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("admin@bmjewellers.com");
  const [password, setPassword] = useState("admin123");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const ok = await login(email, password);
    setBusy(false);
    if (ok) nav("/");
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-app">
      {/* Visual side */}
      <div
        className="hidden lg:flex relative items-end p-12"
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgba(10,10,10,0.2), rgba(10,10,10,0.85)), url(https://images.pexels.com/photos/33257665/pexels-photo-33257665.jpeg)",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="text-white max-w-md">
          <div className="text-[11px] uppercase tracking-[0.35em] text-gold mb-4">A Heritage of Trust</div>
          <h1 className="font-serif text-5xl leading-tight mb-4">Where every gram is weighed in gold standards.</h1>
          <p className="text-white/70 text-sm font-ui leading-relaxed">
            BM Jewellers billing &amp; inventory suite — purity tracking, GST invoicing, and old-gold exchange, designed for the modern Indian counter.
          </p>
        </div>
      </div>

      {/* Form side */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <form onSubmit={onSubmit} className="w-full max-w-sm" data-testid="login-form">
          <div className="flex items-center gap-2 mb-10">
            <Crown size={28} weight="fill" className="text-gold" />
            <div className="font-serif text-2xl">BM Jewellers</div>
          </div>
          <div className="text-[11px] uppercase tracking-[0.25em] text-gray-500 mb-2">Sign in</div>
          <h2 className="font-serif text-3xl mb-8 text-charcoal">Welcome back.</h2>

          <div className="space-y-5">
            <div>
              <Label className="text-[11px] uppercase tracking-[0.15em] text-gray-500">Email</Label>
              <Input
                data-testid="login-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
                className="mt-2 rounded-sm h-11"
              />
            </div>
            <div>
              <Label className="text-[11px] uppercase tracking-[0.15em] text-gray-500">Password</Label>
              <Input
                data-testid="login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                required
                className="mt-2 rounded-sm h-11"
              />
            </div>
            {error && (
              <div data-testid="login-error" className="text-sm text-ruby border border-red-200 bg-red-50 px-3 py-2 rounded-sm">
                {error}
              </div>
            )}
            <Button
              data-testid="login-submit"
              type="submit"
              disabled={busy}
              className="w-full h-12 bg-gold hover:bg-[#9C7E45] text-white rounded-sm font-ui uppercase tracking-wider text-xs"
            >
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </div>
          <div className="mt-8 text-xs text-gray-500 font-ui">
            Default admin: <span className="text-charcoal">admin@bmjewellers.com</span> / <span className="text-charcoal">admin123</span>
          </div>
        </form>
      </div>
    </div>
  );
}
