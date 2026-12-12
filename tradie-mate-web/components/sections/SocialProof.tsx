import { Icon } from "@/components/icons";

// Placeholder testimonials and review counts were removed per the product
// spec decision: no invented reviews or numbers until real customers have
// given quotes. Re-add a TESTIMONIALS array here once genuine, consented
// quotes are available.

const TRUST_POINTS = [
  {
    icon: "dollar" as const,
    title: "Your money, direct",
    body: "Customers pay you through Stripe, straight to your own bank account. TradieMate never holds your funds.",
  },
  {
    icon: "receipt" as const,
    title: "Australian by default",
    body: "GST, ABN and tax-invoice wording built in. Data held in Australia.",
  },
  {
    icon: "wifi" as const,
    title: "Works offline",
    body: "Jobs, invoices, photos and signatures keep working without signal and sync when you're back.",
  },
];

export default function SocialProof() {
  return (
    <section className="py-20 md:py-24 px-page-mobile md:px-page">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <h2 className="text-display text-ink mb-4">
            Built for Australian tradies
          </h2>
          <p className="text-[16px] leading-relaxed text-ink-muted">
            Everything you need to run the day, from the first job to getting
            paid.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {TRUST_POINTS.map((point) => (
            <div key={point.title} className="card">
              <span className="flex text-ok mb-4">
                <Icon name={point.icon} size={22} />
              </span>
              <h3 className="text-item text-ink mb-2">{point.title}</h3>
              <p className="text-body text-ink-muted">{point.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
