import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { inr, num, API } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Printer, WhatsappLogo, EnvelopeSimple, ArrowLeft, DownloadSimple } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function InvoiceView() {
  const { id } = useParams();
  const nav = useNavigate();
  const [inv, setInv] = useState(null);
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    api.get(`/invoices/${id}`).then((r) => setInv(r.data)).catch((e) => console.error("load invoice failed", e));
    api.get("/settings").then((r) => setSettings(r.data)).catch((e) => console.error("load settings failed", e));
  }, [id]);

  if (!inv || !settings) return <div className="text-gray-500">Loading…</div>;

  const onWhatsApp = () => {
    const url = window.location.href;
    const msg = `Hello ${inv.customer_name},\n\nYour invoice ${inv.invoice_number} from ${settings.store_name} for ${inr(inv.grand_total)} is ready.\n\nView: ${url}\n\nThank you!`;
    const mobile = (inv.customer_mobile || "").replace(/\D/g, "");
    const link = `https://wa.me/${mobile.startsWith("91") ? mobile : "91" + mobile}?text=${encodeURIComponent(msg)}`;
    window.open(link, "_blank");
  };
  const onEmail = () => {
    const subject = `Invoice ${inv.invoice_number} from ${settings.store_name}`;
    const body = `Dear ${inv.customer_name},%0D%0A%0D%0APlease find your invoice details below:%0D%0AInvoice: ${inv.invoice_number}%0D%0ATotal: ${inr(inv.grand_total)}%0D%0A%0D%0AView online: ${window.location.href}%0D%0A%0D%0AThank you!`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${body}`;
  };

  const onDownload = async () => {
    try {
      const res = await fetch(`${API}/invoices/${inv.id}/pdf`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to generate PDF");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `invoice-${inv.invoice_number.replace(/\//g, "-")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("PDF download failed", e);
      toast.error(e.message || "Download failed");
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex items-center justify-between flex-wrap gap-3">
        <button onClick={() => nav(-1)} className="flex items-center gap-2 text-sm text-gray-600 hover:text-charcoal"><ArrowLeft size={16} />Back</button>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={onWhatsApp} variant="outline" className="rounded-sm h-10"><WhatsappLogo size={16} className="mr-1" />WhatsApp</Button>
          <Button onClick={onEmail} variant="outline" className="rounded-sm h-10"><EnvelopeSimple size={16} className="mr-1" />Email</Button>
          <Button data-testid="download-pdf-btn" onClick={onDownload} variant="outline" className="rounded-sm h-10"><DownloadSimple size={16} className="mr-1" />Download PDF</Button>
          <Button data-testid="print-btn" onClick={() => window.print()} className="bg-gold hover:bg-[#9C7E45] text-white rounded-sm h-10"><Printer size={16} className="mr-1" />Print</Button>
        </div>
      </div>

      <div className="print-area bg-white border border-gray-200 p-8 sm:p-12 max-w-4xl mx-auto rounded-sm">
        {inv.is_cancelled && (
          <div className="mb-4 px-4 py-2 bg-red-50 border border-red-200 text-ruby text-sm rounded-sm">
            <b>CANCELLED</b> · {inv.cancellation_reason} · {new Date(inv.cancelled_at).toLocaleString("en-IN")}
          </div>
        )}
        {inv.modified_at && !inv.is_cancelled && (
          <div className="mb-3 text-xs text-gray-500 italic">Last modified: {new Date(inv.modified_at).toLocaleString("en-IN")}</div>
        )}
        {/* Header */}
        <div className="flex justify-between items-start border-b border-gray-300 pb-6 mb-6">
          <div>
            {settings.logo && <img src={settings.logo} alt="logo" className="h-14 mb-2" />}
            <div className="font-serif text-3xl text-charcoal">{settings.store_name}</div>
            <div className="text-xs text-gray-600 mt-1 whitespace-pre-line">{settings.address}</div>
            <div className="text-xs text-gray-600">Ph: {settings.phone}</div>
            <div className="text-xs text-gray-600">GSTIN: {settings.gst_number}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-[0.25em] text-gold">Tax Invoice</div>
            <div className="font-serif text-xl mt-1 tab-nums">{inv.invoice_number}</div>
            <div className="text-xs text-gray-600 mt-1">{new Date(inv.created_at).toLocaleString("en-IN")}</div>
          </div>
        </div>

        {/* Customer */}
        <div className="grid sm:grid-cols-2 gap-6 mb-6 text-sm">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Bill To</div>
            <div className="font-medium text-charcoal">{inv.customer_name}</div>
            <div className="text-gray-700">{inv.customer_mobile}</div>
            <div className="text-gray-700 whitespace-pre-line">{inv.customer_address}</div>
            {inv.customer_gst && <div className="text-gray-700">GSTIN: {inv.customer_gst}</div>}
          </div>
        </div>

        {/* Items */}
        <table className="w-full text-sm mb-6">
          <thead>
            <tr className="border-y-2 border-charcoal text-left">
              <th className="py-2 px-1">#</th>
              <th className="py-2 px-1">Description</th>
              <th className="py-2 px-1">HSN</th>
              <th className="py-2 px-1 text-right">Net Wt</th>
              <th className="py-2 px-1 text-right">Rate</th>
              <th className="py-2 px-1 text-right">Metal</th>
              <th className="py-2 px-1 text-right">Making</th>
              <th className="py-2 px-1 text-right">Stone</th>
              <th className="py-2 px-1 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="tab-nums">
            {inv.items.map((it, i) => (
              <tr key={it.uid || it.item_id || `${it.name}-${i}`} className="border-b border-gray-200">
                <td className="py-2 px-1">{i + 1}</td>
                <td className="py-2 px-1"><div className="font-medium">{it.name}</div><div className="text-xs text-gray-500">{it.category} · {it.purity}</div></td>
                <td className="py-2 px-1">{it.hsn_code}</td>
                <td className="py-2 px-1 text-right">{num(it.net_weight)} g</td>
                <td className="py-2 px-1 text-right">{inr(it.rate_per_gram)}</td>
                <td className="py-2 px-1 text-right">{inr(it.metal_value)}</td>
                <td className="py-2 px-1 text-right">{inr((it.making_amount || 0) + (it.wastage_amount || 0))}</td>
                <td className="py-2 px-1 text-right">{inr(it.stone_charges)}</td>
                <td className="py-2 px-1 text-right font-medium">{inr(it.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="flex justify-end mb-6">
          <div className="w-full sm:w-80 space-y-1 text-sm tab-nums">
            <Row k="Subtotal" v={inr(inv.subtotal)} />
            {inv.discount > 0 && <Row k="Discount" v={`- ${inr(inv.discount)}`} />}
            <Row k="Taxable" v={inr(inv.taxable)} />
            <Row k={`CGST @ ${inv.cgst_rate}%`} v={inr(inv.cgst)} />
            <Row k={`SGST @ ${inv.sgst_rate}%`} v={inr(inv.sgst)} />
            <div className="flex justify-between border-t border-gray-300 pt-2 mt-1"><span className="font-medium">Invoice Total</span><span>{inr((inv.taxable||0)+(inv.cgst||0)+(inv.sgst||0))}</span></div>
            {inv.exchange_value > 0 && (
              <>
                <div className="flex justify-between"><span>Less: Old {inv.exchange_metal || "Gold"} Exchange</span><span className="text-ruby">- {inr(inv.exchange_value)}</span></div>
                <div className="text-[10px] text-gray-500 text-right">{inv.exchange_metal} · {num(inv.exchange_weight)} g @ {inr(inv.exchange_rate)}/g</div>
              </>
            )}
            <div className="flex justify-between border-t-2 border-charcoal pt-2 mt-2">
              <span className="font-ui font-semibold">Final Balance Payable</span>
              <span className="font-serif text-xl">{inr(inv.grand_total)}</span>
            </div>
            <Row k="Paid" v={inr(inv.paid_amount)} />
            {inv.balance > 0.01 && <Row k="Balance" v={inr(inv.balance)} accent="text-ruby font-semibold" />}
          </div>
        </div>

        {/* Payments */}
        <div className="text-xs text-gray-600 mb-6">
          Payment Mode: {inv.payments.map((p, i) => <span key={i}>{p.method} · {inr(p.amount)}{i < inv.payments.length - 1 ? " · " : ""}</span>)}
        </div>

        {/* Footer */}
        <div className="border-t border-gray-300 pt-4 grid sm:grid-cols-2 gap-6 text-xs text-gray-600">
          <div>
            <div className="font-semibold text-charcoal uppercase tracking-wider text-[10px] mb-1">Terms &amp; Conditions</div>
            <div className="whitespace-pre-line">{settings.terms}</div>
          </div>
          <div className="text-right">
            {settings.upi_qr && <img src={settings.upi_qr} alt="UPI" className="h-24 inline-block" />}
            <div className="font-serif text-base text-charcoal mt-4">{settings.footer_message}</div>
            <div className="text-[10px] uppercase tracking-wider text-gold mt-1">For {settings.store_name}</div>
            <div className="mt-8 border-t border-gray-300 pt-1">Authorised Signatory</div>
          </div>
        </div>
      </div>
    </div>
  );
}

const Row = ({ k, v, accent }) => (
  <div className="flex justify-between">
    <span className="text-gray-600">{k}</span>
    <span className={accent || ""}>{v}</span>
  </div>
);
