import Image from "next/image";
import { Icon, AppleLogo, GooglePlayLogo } from "@/components/icons";

const TRUST_ITEMS = [
  { icon: "dollar" as const, label: "GST auto-calculated" },
  { icon: "check-circle" as const, label: "ABN verified" },
  { icon: "sync" as const, label: "Xero integrated" },
  { icon: "wifi-off" as const, label: "Works offline" },
];

export default function Hero() {
  return (
    <section className="pt-32 pb-20 px-page-mobile md:px-page overflow-hidden">
      <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-16 items-center">
        <div>
          <span className="badge b-c mb-6">
            <span className="badge-icon">
              <Icon name="check-circle" size={12} />
            </span>
            Built for the Australian working day
          </span>
          <h1 className="text-hero-mobile lg:text-hero text-ink mb-6">
            Know where to go.
            <br />
            Know what to charge.
            <br />
            <span className="text-cta">Get paid fast.</span>
          </h1>
          <p className="text-[17px] leading-relaxed text-ink-muted mb-8 max-w-md">
            Built for Australian tradies — plumbers, electricians, carpenters,
            and more. Quotes, invoices, tracking and paperwork handled, so you
            can stay on the tools.
          </p>
          <div className="flex flex-wrap gap-3 mb-6">
            <a href="#cta" className="btn btn-p btn-lg">
              Download Free
            </a>
            <a href="#features" className="btn btn-o btn-lg">
              See how it works
            </a>
          </div>
          <div id="download" className="flex flex-wrap gap-3">
            <a
              href="https://apps.apple.com/au"
              target="_blank"
              rel="noopener noreferrer"
              className="chip store-chip"
            >
              <AppleLogo size={20} />
              <span>App Store</span>
            </a>
            <a
              href="https://play.google.com/store"
              target="_blank"
              rel="noopener noreferrer"
              className="chip store-chip"
            >
              <GooglePlayLogo size={18} />
              <span>Google Play</span>
            </a>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[320px]">
          <div className="card p-2 shadow-elevated">
            <Image
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuCyrNt_5ZbPuFr-gdu48eP5RJhrdtqrDRDFCC6R8-mB3aOQeCy4VIGcTYzZEoFiznGBjGSD6blJ2osETvt-IBfwXbPY-o70dk0gwLYQA3mP8DgZQIK_Ur7g7kygXaUvh6L6sID6epj4mzKj29SLmp5tnmS4s8ih21n9qKainDzjxWehqpsX2uCS93Mq2tbCNFxEqFvDDBK4KXVBoX9C55nCbSUhCsm-yvzOLYbmhaZQChqnOARQhqo62mCZMBnvwhQ9cHAzzOtm6gk"
              alt="Mobile app dashboard"
              width={500}
              height={800}
              className="w-full h-auto rounded-[10px]"
              priority
            />
          </div>

          <span className="badge b-ok absolute -left-4 top-10 shadow-card">
            <span className="badge-icon">
              <Icon name="check" size={12} />
            </span>
            Paid · $450.00
          </span>
          <span className="badge b-c absolute -right-4 bottom-12 shadow-card">
            <span className="badge-icon">
              <Icon name="navigate" size={12} />
            </span>
            On the way · 12 min
          </span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto mt-16 pt-6 border-t border-line flex flex-wrap justify-between gap-x-8 gap-y-3">
        {TRUST_ITEMS.map((item) => (
          <span key={item.label} className="flex items-center gap-2 text-cta">
            <Icon name={item.icon} size={16} />
            <span className="text-caption text-ink-muted">{item.label}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
