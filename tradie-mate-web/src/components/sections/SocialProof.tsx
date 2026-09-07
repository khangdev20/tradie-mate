import { Icon } from "@/components/icons";

const TESTIMONIALS = [
  {
    quote:
      "Changed the game for my plumbing business. I get paid before I even leave the driveway now — no more chasing late invoices on Sundays.",
    name: "Jake M.",
    role: "Plumber, Sydney",
  },
  {
    quote:
      "The document management saved me. Got an alert for my insurance renewal before it lapsed. Worth every cent for the peace of mind.",
    name: "Sarah K.",
    role: "Electrician, Melbourne",
  },
  {
    quote:
      "Simplest app I've used. No junk, just the info I need. Customer tracking means my clients stop calling me every five minutes asking where I am.",
    name: "Tom B.",
    role: "Carpenter, Brisbane",
  },
];

export default function SocialProof() {
  return (
    <section className="py-20 md:py-24 px-page-mobile md:px-page">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <div className="flex justify-center mb-4">
            <span className="stars">
              {Array.from({ length: 5 }).map((_, i) => (
                <Icon key={i} name="star" size={18} />
              ))}
            </span>
          </div>
          <h2 className="text-display text-ink mb-4">
            Loved by tradies across Australia
          </h2>
          <p className="text-caption text-ink-muted uppercase tracking-[0.08em]">
            4.8 from 2,400+ reviews · NSW · VIC · QLD · WA · SA
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((testimonial) => (
            <figure key={testimonial.name} className="card">
              <div className="stars mb-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Icon key={i} name="star" size={14} />
                ))}
              </div>
              <blockquote className="text-body text-ink mb-6">
                &ldquo;{testimonial.quote}&rdquo;
              </blockquote>
              <figcaption className="flex items-center gap-3">
                <span className="av av-sm">{testimonial.name.charAt(0)}</span>
                <span>
                  <span className="block text-item text-ink">{testimonial.name}</span>
                  <span className="block text-caption text-stone">{testimonial.role}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
