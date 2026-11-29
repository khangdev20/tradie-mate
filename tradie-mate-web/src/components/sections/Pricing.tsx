import { Icon } from "@/components/icons";

type Plan = {
  name: string;
  tagline: string;
  price: string;
  was?: string;
  priceNote?: string;
  popular: boolean;
  features: string[];
  cta: string;
  ctaClass: string;
};

const PLANS: Plan[] = [
  {
    name: "Free",
    tagline: "Great for getting started.",
    price: "$0",
    popular: false,
    features: [
      "1 tradie account",
      "10 jobs per month",
      "5 invoices per month",
      "Basic invoicing & GST",
    ],
    cta: "Start for Free",
    ctaClass: "btn-o",
  },
  {
    name: "Solo",
    tagline: "For tradies working on their own.",
    price: "$19",
    was: "$29",
    priceNote: "Founding price — kept for as long as you stay subscribed. $29 after launch.",
    popular: true,
    features: [
      "Unlimited jobs & invoices",
      "Xero sync",
      "Live customer tracking",
      "Tap-to-pay on site",
      "Licence & document alerts",
      "7-day free trial, no card needed",
    ],
    cta: "Claim the founding price",
    ctaClass: "btn-p",
  },
];

export default function Pricing() {
  return (
    <section id="pricing" className="py-20 md:py-24 px-page-mobile md:px-page bg-surface">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="section-label mb-3">Pricing</span>
          <h2 className="text-display text-ink mb-4">Straightforward pricing</h2>
          <p className="text-[16px] leading-relaxed text-ink-muted">
            Choose the plan that fits your crew. Prices in AUD, GST included.
            No lock-in contracts.
          </p>
        </div>
        <div className="max-w-3xl mx-auto grid md:grid-cols-2 gap-6 items-stretch">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`${plan.popular ? "card shadow-elevated border-line-strong" : "card-s"} relative flex flex-col p-8`}
            >
              {plan.popular && (
                <span className="badge b-c absolute -top-3 left-1/2 -translate-x-1/2 shadow-card">
                  Most popular
                </span>
              )}
              <div className="mb-6">
                <h3 className="text-card text-ink">{plan.name}</h3>
                <div className="flex items-end gap-2 mt-3">
                  {plan.was && (
                    <span className="text-[22px] font-medium tracking-tight leading-none text-stone line-through pb-1">
                      {plan.was}
                    </span>
                  )}
                  <span className="text-[40px] font-semibold tracking-tight leading-none text-ink">
                    {plan.price}
                  </span>
                  <span className="text-caption text-stone pb-1">/month</span>
                </div>
                <p className="text-caption text-ink-muted mt-2">{plan.tagline}</p>
                {plan.priceNote && (
                  <p className="text-caption text-ink-muted mt-1">{plan.priceNote}</p>
                )}
              </div>
              <ul className="space-y-3 mb-8 flex-1">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-3 text-body text-ink">
                    <span className="flex text-ok">
                      <Icon name="check" size={16} />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
              <a href="#cta" className={`btn ${plan.ctaClass} btn-block`}>
                {plan.cta}
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
