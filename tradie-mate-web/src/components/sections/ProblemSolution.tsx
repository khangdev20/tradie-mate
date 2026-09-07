import { Icon } from "@/components/icons";

const ITEMS = [
  {
    icon: "receipt" as const,
    title: "No more chasing payments",
    copy: "Generate an invoice and collect payment on-site with tap-to-pay. Professional PDFs sent in seconds — paid before you leave the driveway.",
  },
  {
    icon: "calendar" as const,
    title: "Never miss a job",
    copy: "Your smart dashboard shows today's schedule at a glance, with one-tap navigation to the next site. No more paper diaries.",
  },
  {
    icon: "file" as const,
    title: "Licences always in order",
    copy: "Keep your documents in one place and get proactive expiry alerts for trade licences and insurance — before they lapse.",
  },
];

export default function ProblemSolution() {
  return (
    <section className="py-20 md:py-24 px-page-mobile md:px-page bg-surface">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <h2 className="text-display text-ink mb-4">
            Less admin. More time on the tools.
          </h2>
          <p className="text-[16px] leading-relaxed text-ink-muted">
            Every tradie knows the feeling — the work is easy, the paperwork is
            the hard part. TradieMate handles it.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {ITEMS.map((item) => (
            <div key={item.title} className="card">
              <span className="liico mb-5">
                <Icon name={item.icon} size={22} />
              </span>
              <h3 className="text-card text-ink mb-2">{item.title}</h3>
              <p className="text-body text-ink-muted">{item.copy}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
