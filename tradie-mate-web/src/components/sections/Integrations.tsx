const PARTNERS = ["Google Maps", "stripe", "xero", "Square", "twilio"];

export default function Integrations() {
  return (
    <section className="py-12 px-page-mobile md:px-page border-y border-line">
      <div className="max-w-6xl mx-auto">
        <div className="section-label text-center mb-8">Works with your tools</div>
        <div className="flex flex-wrap justify-center items-center gap-x-14 gap-y-6">
          {PARTNERS.map((partner) => (
            <span
              key={partner}
              className="text-[20px] font-semibold tracking-tight text-ink-muted opacity-70 transition-opacity hover:opacity-100"
            >
              {partner}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
