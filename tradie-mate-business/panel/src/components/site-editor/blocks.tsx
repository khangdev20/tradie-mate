// Website section components for the Puck editor.
//
// The 27 blocks here are the runtime port of docs/design/site-templates/*.dc.html.
// They are pure (no hooks, no event handlers) so the same component renders inside the
// Puck client canvas AND in the server-rendered <Render> preview / Astro build.
//
// Theme: `packThemeVars()` (packs.ts) puts the selected pack's palette on the canvas as
// --st-* / --tm-* variables; every block reads those, so one component set covers all packs.
import type { CSSProperties, ReactElement, ReactNode } from "react";

const mono = "var(--font, Inter, system-ui, sans-serif)";
const display = "var(--st-display-font, var(--font, Inter, system-ui, sans-serif))";

export type BlockProps = {
  id?: string;
  variant?: string;
  tone?: string;
  align?: string;
  mark?: string;
  divider?: boolean;
  inCard?: boolean;
  photos?: boolean;
  serifNames?: boolean;
  label?: string;
  [key: string]: unknown;
};

type ToneVars = { bg: string; fg: string; sub: string; line: string; card: string };

function toneVars(tone?: string): ToneVars {
  if (tone === "dark") {
    return {
      bg: "var(--st-dark, #1F3D2B)",
      fg: "var(--st-on-dark, #FFFFFF)",
      sub: "var(--st-muted-dark, #CFE0D3)",
      line: "var(--st-line-dark, #2A4A37)",
      card: "var(--st-card-dark, #264533)",
    };
  }
  if (tone === "brand") {
    return {
      bg: "var(--st-brand, #2E6B45)",
      fg: "var(--st-on-brand, #FFFFFF)",
      sub: "var(--st-on-brand, #FFFFFF)",
      line: "rgba(255,255,255,0.28)",
      card: "rgba(255,255,255,0.14)",
    };
  }
  if (tone === "surface") {
    return {
      bg: "var(--tm-fill, #F3F2EE)",
      fg: "var(--tm-ink, #1A1A1A)",
      sub: "var(--tm-muted, #605E58)",
      line: "var(--tm-hairline, #E8E6E0)",
      card: "var(--tm-surface, #FFFFFF)",
    };
  }
  return {
    bg: "var(--tm-canvas, #FAFAF8)",
    fg: "var(--tm-ink, #1A1A1A)",
    sub: "var(--tm-muted, #605E58)",
    line: "var(--tm-hairline, #E8E6E0)",
    card: "var(--tm-surface, #FFFFFF)",
  };
}

type VarStyle = CSSProperties & { [key: `--${string}`]: string };

function toneStyle(tone?: string): VarStyle {
  const t = toneVars(tone);
  return {
    background: t.bg,
    color: t.fg,
    "--st-sub": t.sub,
    "--st-line": t.line,
    "--st-card": t.card,
  };
}

const SAMPLE = {
  business: "Dave's Plumbing",
  area: "Brisbane · 25 km",
  phone: "0412 555 019",
  email: "dave@davesplumbing.com.au",
  address: "14 Cleveland St, Paddington QLD",
  eyebrow: "Licensed plumber · QBCC 1234567",
  headline: "Hot water, drains and bathrooms across Brisbane",
  lede: "Fixed prices before we start. Same-day for leaks and blocked drains.",
  nav: ["Services", "Our work", "Reviews", "Areas", "Contact"],
  trust: ["Licensed", "Insured", "Fixed quotes", "12 years in trade"],
  stats: ["12 years", "1,840 jobs", "4.9 rating"],
  services: [
    { name: "Blocked drain", detail: "Camera and jetter. From", price: "$180" },
    { name: "Hot water service", detail: "Repair or replace. From", price: "$420" },
    { name: "Tap or toilet repair", detail: "Same day. From", price: "$140" },
    { name: "Bathroom renovation", detail: "Design to handover", price: "Quote" },
  ],
  steps: ["Tell us the job", "Get a fixed price", "We turn up on time"],
  reviews: [
    { quote: "Came same day, fixed the hot water fast. Tidy and fair price.", author: "Sarah K, Paddington", rating: 5 },
    { quote: "Cleared a blocked drain and explained everything. Will use again.", author: "Tom R, Bardon", rating: 5 },
    { quote: "Took the stress out of our bathroom reno. Great communication.", author: "Priya N, Ashgrove", rating: 5 },
  ],
  work: [
    { label: "Kitchen sink trap, Paddington" },
    { label: "Bathroom rough-in, Ashgrove" },
    { label: "Hot water swap, Milton" },
  ],
  faqs: [
    ["Do you charge a call-out fee?", "No call-out fee for jobs we quote. You approve the fixed price before we start."],
    ["Are you licensed and insured?", "Yes. QBCC licensed and covered by $5M public liability, checked every year."],
    ["Can I get a quote today?", "Send the form and we reply the same day, usually within two hours."],
    ["Do you work weekends?", "Yes, Saturday mornings and 24/7 for emergencies."],
  ],
  suburbs: ["Paddington", "Bardon", "Ashgrove", "Milton", "Toowong", "Indooroopilly"],
  licences: ["Plumbing licence · QBCC · to 14 Aug 2027", "Public liability · $5M · to 2 Mar 2027", "White Card · to 7 Dec 2026"],
  payments: ["Card on site", "PayID or bank transfer", "Pay later by invoice"],
  quoteLines: [
    ["Blocked drain clear", "$180.00"],
    ["Camera inspection", "$90.00"],
    ["GST", "$27.00"],
  ],
  page: "Services",
};

/* ── Primitives ── */
function Panel({
  tone = "base",
  align,
  labelledBy,
  children,
}: {
  tone?: string;
  align?: string;
  labelledBy?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      style={{
        ...toneStyle(tone),
        fontFamily: mono,
        padding: "calc(64px * var(--st-density, 1)) 24px",
      }}
    >
      <div
        style={{
          maxWidth: "var(--st-max-w, 1100px)",
          margin: "0 auto",
          textAlign: (align ?? "left") as CSSProperties["textAlign"],
        }}
      >
        {children}
      </div>
    </section>
  );
}

function H2({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2
      id={id}
      style={{
        margin: 0,
        fontFamily: display,
        fontSize: "calc(32px * var(--st-head-scale, 1))",
        lineHeight: 1.15,
        letterSpacing: "var(--st-display-tracking, -0.02em)",
        fontWeight: 600,
      }}
    >
      {children}
    </h2>
  );
}

function Lede({ children }: { children: ReactNode }) {
  return (
    <p style={{ margin: "12px 0 0", fontSize: 17, lineHeight: 1.55, color: "var(--st-sub, #605E58)", maxWidth: 620 }}>
      {children}
    </p>
  );
}

function Btn({
  children,
  kind = "primary",
  href = "#quote",
}: {
  children: ReactNode;
  kind?: "primary" | "secondary" | "onDark" | "ghost";
  href?: string;
}) {
  const base: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    padding: "0 20px",
    borderRadius: "var(--st-chip-r, 12px)",
    fontWeight: 600,
    fontSize: 15,
    textDecoration: "none",
    boxSizing: "border-box",
  };
  if (kind === "primary") return <a href={href} style={{ ...base, background: "var(--st-brand, #2E6B45)", color: "var(--st-on-brand, #FFFFFF)" }}>{children}</a>;
  if (kind === "onDark") return <a href={href} style={{ ...base, background: "var(--tm-surface, #FFFFFF)", color: "var(--st-dark, #1F3D2B)" }}>{children}</a>;
  if (kind === "ghost") return <a href={href} style={{ ...base, color: "inherit" }}>{children}</a>;
  return <a href={href} style={{ ...base, background: "transparent", border: "1px solid var(--st-line, #C9C6BD)", color: "inherit" }}>{children}</a>;
}

function Box({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        background: "var(--st-card, #FFFFFF)",
        border: "1px solid var(--st-line, #E8E6E0)",
        borderRadius: "var(--st-card-r, 16px)",
        padding: 20,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Photo({ label, height = 260 }: { label: string; height?: number }) {
  return (
    <div
      role="img"
      aria-label={`${label} photo placeholder`}
      style={{
        height,
        borderRadius: "calc(var(--st-card-r, 16px) + 4px)",
        background: "linear-gradient(135deg, var(--tm-fill, #F3F2EE), var(--tm-hairline, #E8E6E0))",
        display: "flex",
        alignItems: "flex-end",
        padding: 16,
        color: "var(--tm-muted, #605E58)",
        fontSize: 13,
        boxSizing: "border-box",
      }}
    >
      {label}
    </div>
  );
}

function Stars({ value = 5 }: { value?: number }) {
  const n = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span role="img" aria-label={`${n} out of 5 stars`} style={{ color: "var(--st-brand, #2E6B45)", letterSpacing: 2 }}>
      {"★".repeat(n)}
      {"☆".repeat(5 - n)}
    </span>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        minHeight: 36,
        padding: "0 14px",
        borderRadius: "var(--st-chip-r, 999px)",
        border: "1px solid var(--st-line, #C9C6BD)",
        fontSize: 14,
      }}
    >
      {children}
    </span>
  );
}

const Rule = () => <div style={{ height: 1, background: "var(--st-line, #E8E6E0)", margin: "20px 0" }} />;

/* ── Chrome ── */
export function EmergencyBar({ tone = "dark", align }: BlockProps) {
  const t = toneVars(tone);
  return (
    <div style={{ background: t.bg, color: t.fg, fontFamily: mono, fontSize: 13 }}>
      <div
        style={{
          maxWidth: "var(--st-max-w, 1100px)",
          margin: "0 auto",
          padding: "9px 24px",
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "center",
          justifyContent: align === "center" ? "center" : "space-between",
        }}
      >
        <span>24/7 emergency call-outs · {SAMPLE.area}</span>
        <a href={`tel:${SAMPLE.phone.replace(/\s/g, "")}`} style={{ color: "inherit", fontWeight: 600 }}>
          Call {SAMPLE.phone}
        </a>
      </div>
    </div>
  );
}

export function SiteHeader({ tone = "base", divider = true }: BlockProps) {
  const t = toneVars(tone);
  return (
    <header style={{ background: t.bg, color: t.fg, borderBottom: divider === false ? "none" : `1px solid ${t.line}` }}>
      <div
        style={{
          maxWidth: "var(--st-max-w, 1100px)",
          margin: "0 auto",
          padding: "14px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <a href="#top" style={{ display: "flex", alignItems: "center", gap: 10, color: "inherit", textDecoration: "none", fontWeight: 600, fontFamily: display }}>
          <span aria-hidden style={{ width: 28, height: 28, borderRadius: 8, background: t.bg === "var(--st-dark, #1F3D2B)" ? "var(--st-on-dark, #fff)" : "var(--st-brand, #2E6B45)", display: "inline-block" }} />
          {SAMPLE.business}
        </a>
        <nav aria-label="Main" style={{ display: "flex", flexWrap: "wrap", gap: 18, fontSize: 14 }}>
          {SAMPLE.nav.map((item) => (
            <a key={item} href="#quote" style={{ color: "inherit", textDecoration: "none" }}>
              {item}
            </a>
          ))}
        </nav>
        <Btn href={`tel:${SAMPLE.phone.replace(/\s/g, "")}`}>Call {SAMPLE.phone}</Btn>
      </div>
    </header>
  );
}

export function SiteFooter({ tone = "dark" }: BlockProps) {
  const t = toneVars(tone);
  return (
    <footer style={{ background: t.bg, color: t.fg, fontFamily: mono }}>
      <div
        style={{
          maxWidth: "var(--st-max-w, 1100px)",
          margin: "0 auto",
          padding: "48px 24px 36px",
          display: "grid",
          gridTemplateColumns: "minmax(0, 1.4fr) repeat(2, minmax(0, 1fr))",
          gap: 28,
        }}
      >
        <div>
          <p style={{ margin: 0, fontWeight: 600, fontFamily: display }}>{SAMPLE.business}</p>
          <p style={{ margin: "8px 0 0", color: t.sub, fontSize: 14 }}>{SAMPLE.address}</p>
          <p style={{ margin: "4px 0 0", color: t.sub, fontSize: 14 }}>{SAMPLE.phone} · {SAMPLE.email}</p>
        </div>
        <nav aria-label="Footer" style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 14 }}>
          {SAMPLE.nav.map((item) => (
            <a key={item} href="#quote" style={{ color: "inherit", textDecoration: "none" }}>
              {item}
            </a>
          ))}
        </nav>
        <div style={{ fontSize: 13, color: t.sub }}>
          <p style={{ margin: 0 }}>Licensed &amp; insured</p>
          <p style={{ margin: "8px 0 0" }}>© {new Date().getFullYear()} {SAMPLE.business}</p>
        </div>
      </div>
    </footer>
  );
}

export function StickyCallBar() {
  return (
    <div style={{ position: "sticky", bottom: 0, zIndex: 5, background: "var(--tm-surface, #fff)", borderTop: "1px solid var(--st-line, #E8E6E0)", padding: "10px 16px", display: "flex", gap: 10, justifyContent: "center" }}>
      <Btn href={`tel:${SAMPLE.phone.replace(/\s/g, "")}`}>Call</Btn>
      <Btn kind="secondary" href="#book">Book</Btn>
    </div>
  );
}

/* ── Content ── */
export function Hero({ variant = "split", tone = "base", align }: BlockProps) {
  const t = toneVars(tone);
  const isPhoto = ["split", "overlay", "local", "trustPanel"].includes(variant);
  const isLocal = variant === "local";
  const isPage = variant === "page";
  const center = variant === "statement" || variant === "swatch" || align === "center";
  return (
    <section style={{ ...toneStyle(tone), fontFamily: mono, padding: "calc(72px * var(--st-density, 1)) 24px" }}>
      <div
        style={{
          maxWidth: "var(--st-max-w, 1100px)",
          margin: "0 auto",
          display: "grid",
          gridTemplateColumns: isPhoto && variant !== "overlay" ? "minmax(0, 1.05fr) minmax(0, 1fr)" : "minmax(0, 1fr)",
          gap: 48,
          alignItems: "center",
          textAlign: center ? "center" : "left",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 18, alignItems: center ? "center" : "flex-start" }}>
          {isPage ? (
            <nav aria-label="Breadcrumb" style={{ fontSize: 14, color: t.sub }}>
              <ol style={{ display: "flex", gap: 8, listStyle: "none", margin: 0, padding: 0 }}>
                <li><a href="#top" style={{ color: "inherit" }}>Home</a></li>
                <li aria-hidden>›</li>
                <li aria-current="page">{SAMPLE.page}</li>
              </ol>
            </nav>
          ) : null}
          <span style={{ fontSize: 15, fontWeight: 600, color: "var(--st-brand, #2E6B45)" }}>{SAMPLE.eyebrow}</span>
          <h1
            style={{
              margin: 0,
              fontFamily: display,
              fontSize: `calc(${variant === "statement" ? "52px" : "44px"} * var(--st-head-scale, 1))`,
              lineHeight: 1.06,
              letterSpacing: "var(--st-display-tracking, -0.02em)",
              fontWeight: 600,
              maxWidth: 680,
            }}
          >
            {SAMPLE.headline}
          </h1>
          <p style={{ margin: 0, fontSize: 19, lineHeight: 1.55, color: t.sub, maxWidth: 560 }}>{SAMPLE.lede}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: center ? "center" : "flex-start" }}>
            <Btn>Get a quote</Btn>
            <Btn kind="secondary" href="#book">Book a time</Btn>
          </div>
          {isLocal ? (
            <Box style={{ width: "100%", maxWidth: 520 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 15, fontWeight: 500 }}>
                Do you come to my suburb?
                <input aria-label="Your suburb" placeholder="Type your suburb" style={{ height: 48, border: "1px solid var(--st-line)", borderRadius: 12, padding: "0 14px", fontSize: 16, background: "var(--tm-surface)", color: "var(--tm-ink)" }} />
              </label>
              <p style={{ margin: "8px 0 0", fontSize: 14, color: t.sub }}>We cover {SAMPLE.area}.</p>
            </Box>
          ) : null}
        </div>
        {isPhoto ? <Photo label={isLocal ? "Local van photo" : "Finished job photo"} height={400} /> : null}
      </div>
    </section>
  );
}

export function TrustBar({ variant = "ticks", tone = "base" }: BlockProps) {
  const items = variant === "stats" ? SAMPLE.stats : SAMPLE.trust;
  return (
    <Panel tone={tone} align="center">
      <div style={{ display: "flex", flexWrap: "wrap", gap: variant === "stats" ? 40 : 24, justifyContent: "space-between", alignItems: "center" }}>
        {items.map((item) => (
          <span key={item} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15 }}>
            <span aria-hidden style={{ color: "var(--st-brand)" }}>{variant === "dots" ? "●" : "✓"}</span>
            {item}
          </span>
        ))}
      </div>
    </Panel>
  );
}

export function PriceList({ variant = "rows", tone = "surface" }: BlockProps) {
  const grid = variant === "grid" || variant === "tiles";
  return (
    <Panel tone={tone} labelledBy="price-title">
      <H2 id="price-title">What I do</H2>
      <Lede>Fixed prices before we start. No surprises.</Lede>
      <div style={{ marginTop: 28, display: "grid", gridTemplateColumns: grid ? "repeat(auto-fit, minmax(220px, 1fr))" : "1fr", gap: grid ? 16 : 0 }}>
        {SAMPLE.services.map((s) =>
          grid ? (
            <Box key={s.name}>
              <strong style={{ display: "block", fontSize: 16 }}>{s.name}</strong>
              <span style={{ display: "block", marginTop: 4, fontSize: 14, color: "var(--st-sub)" }}>{s.detail}</span>
              <span style={{ display: "block", marginTop: 12, fontSize: 22, fontWeight: 600 }}>{s.price}</span>
            </Box>
          ) : (
            <div key={s.name} style={{ display: "flex", alignItems: "baseline", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--st-line)" }}>
              <span style={{ fontWeight: 500 }}>{s.name}</span>
              <span style={{ fontSize: 14, color: "var(--st-sub)" }}>{s.detail}</span>
              <span style={{ marginLeft: "auto", fontWeight: 600 }}>{s.price}</span>
            </div>
          ),
        )}
      </div>
    </Panel>
  );
}

export function Steps({ variant = "cards", tone = "base" }: BlockProps) {
  return (
    <Panel tone={tone} labelledBy="steps-title">
      <H2 id="steps-title">How it works</H2>
      <div style={{ marginTop: 28, display: "grid", gridTemplateColumns: variant === "line" ? "1fr" : "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        {SAMPLE.steps.map((step, i) => (
          <div
            key={step}
            style={{
              display: "flex",
              gap: 14,
              alignItems: "flex-start",
              padding: variant === "cards" ? 20 : 0,
              background: variant === "cards" ? "var(--st-card)" : "transparent",
              border: variant === "cards" ? "1px solid var(--st-line)" : "none",
              borderRadius: "var(--st-card-r)",
            }}
          >
            <span aria-hidden style={{ flex: "none", width: 36, height: 36, borderRadius: "50%", background: "var(--st-brand)", color: "var(--st-on-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600 }}>{i + 1}</span>
            <span style={{ fontSize: 16 }}>{step}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function TrackLive({ variant = "promo", tone = "surface" }: BlockProps) {
  return (
    <Panel tone={tone}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 28, alignItems: "center" }}>
        <div>
          <H2>Track your tradie live</H2>
          <Lede>See when we are on the way, with an arrival time you can trust.</Lede>
          <div style={{ marginTop: 20 }}><Btn>See how tracking works</Btn></div>
        </div>
        <Photo label={variant === "mapFirst" ? "Live map" : "On the way"} height={240} />
      </div>
    </Panel>
  );
}

export function Reviews({ variant = "cards", tone = "surface" }: BlockProps) {
  return (
    <Panel tone={tone} labelledBy="reviews-title">
      <H2 id="reviews-title">What customers say</H2>
      {variant === "score" ? (
        <div style={{ marginTop: 16, display: "flex", alignItems: "baseline", gap: 12 }}>
          <span style={{ fontSize: 44, fontWeight: 600 }}>4.9</span>
          <Stars value={5} />
          <span style={{ color: "var(--st-sub)", fontSize: 14 }}>from 128 reviews</span>
        </div>
      ) : null}
      <div style={{ marginTop: 24, display: "grid", gridTemplateColumns: variant === "feature" ? "1fr" : "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
        {(variant === "feature" ? SAMPLE.reviews.slice(0, 1) : SAMPLE.reviews).map((r) => (
          <Box key={r.author}>
            <Stars value={r.rating} />
            <p style={{ margin: "12px 0 0", fontSize: 16 }}>“{r.quote}”</p>
            <p style={{ margin: "8px 0 0", fontSize: 14, color: "var(--st-sub)" }}>{r.author}</p>
          </Box>
        ))}
      </div>
    </Panel>
  );
}

export function About({ tone = "base" }: BlockProps) {
  return (
    <Panel tone={tone}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 0.9fr)", gap: 32, alignItems: "center" }}>
        <div>
          <H2>Local, licensed and on time</H2>
          <Lede>I have looked after plumbing in Brisbane&apos;s inner west for 12 years. Same tradie, same number, no call centre.</Lede>
          <div style={{ marginTop: 20, display: "flex", gap: 12, flexWrap: "wrap" }}>
            {SAMPLE.trust.map((item) => <Chip key={item}>{item}</Chip>)}
          </div>
        </div>
        <Photo label="Dave on the job" height={300} />
      </div>
    </Panel>
  );
}

export function BookPay({ tone = "dark" }: BlockProps) {
  return (
    <Panel tone={tone} align="center">
      <H2>Book and pay in one place</H2>
      <Lede>Pick a time that suits you and pay by card, PayID or invoice.</Lede>
      <div style={{ marginTop: 24, display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
        <Btn>Request a booking</Btn>
        <Btn kind="secondary" href="#quote">Pay an invoice</Btn>
      </div>
    </Panel>
  );
}

export function RecentWork({ variant = "grid", tone = "surface" }: BlockProps) {
  return (
    <Panel tone={tone} labelledBy="work-title">
      <H2 id="work-title">Recent work</H2>
      <Lede>From jobs finished in the app.</Lede>
      <div style={{ marginTop: 24, display: "grid", gridTemplateColumns: variant === "pairs" ? "repeat(2, minmax(0,1fr))" : "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        {SAMPLE.work.map((w) => (
          <figure key={w.label} style={{ margin: 0 }}>
            <Photo label={w.label} height={variant === "mosaic" ? 200 : 160} />
            <figcaption style={{ marginTop: 6, fontSize: 13, color: "var(--st-sub)" }}>{w.label}</figcaption>
          </figure>
        ))}
      </div>
    </Panel>
  );
}

export function BeforeAfter({ tone = "base" }: BlockProps) {
  return (
    <Panel tone={tone} labelledBy="ba-title">
      <H2 id="ba-title">Before and after</H2>
      <div style={{ marginTop: 20, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <figure style={{ margin: 0 }}>
          <Photo label="Before" height={220} />
          <figcaption style={{ marginTop: 6, fontSize: 13, color: "var(--st-sub)" }}>Before</figcaption>
        </figure>
        <figure style={{ margin: 0 }}>
          <Photo label="After" height={220} />
          <figcaption style={{ marginTop: 6, fontSize: 13, color: "var(--st-sub)" }}>After</figcaption>
        </figure>
      </div>
    </Panel>
  );
}

export function Projects({ tone = "surface" }: BlockProps) {
  return (
    <Panel tone={tone} labelledBy="projects-title">
      <H2 id="projects-title">Projects</H2>
      <div style={{ marginTop: 24, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
        {SAMPLE.work.map((w) => <Box key={w.label} style={{ padding: 0, overflow: "hidden" }}><Photo label={w.label} height={180} /><p style={{ margin: 0, padding: 14, fontSize: 15 }}>{w.label}</p></Box>)}
      </div>
    </Panel>
  );
}

export function Licences({ variant = "cards" }: BlockProps) {
  return (
    <Panel tone="base" labelledBy="licences-title">
      <H2 id="licences-title">Licences and insurance</H2>
      <Lede>Checked from the tradie&apos;s documents. Badges drop off when a document expires.</Lede>
      <div style={{ marginTop: 20, display: "grid", gridTemplateColumns: variant === "cards" ? "repeat(auto-fit, minmax(220px, 1fr))" : "1fr", gap: 12 }}>
        {SAMPLE.licences.map((l) => (
          <div key={l} style={{ display: variant === "rows" ? "flex" : "block", justifyContent: "space-between", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--st-line)" }}>
            <span style={{ fontSize: 15 }}>{l}</span>
            <span style={{ fontSize: 13, color: "var(--st-brand)", fontWeight: 600 }}>Checked</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function Guarantee({ tone = "surface" }: BlockProps) {
  return (
    <Panel tone={tone} align="center">
      <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 120, height: 120, borderRadius: "50%", border: "3px solid var(--st-brand)", color: "var(--st-brand)", fontWeight: 700, fontSize: 22 }}>
        12 months
      </div>
      <H2>Guarantee</H2>
      <Lede>If something we fixed plays up within 12 months, we come back and fix it free.</Lede>
    </Panel>
  );
}

export function ServiceArea({ variant = "chips", tone = "surface" }: BlockProps) {
  return (
    <Panel tone={tone} labelledBy="area-title">
      <H2 id="area-title">Suburbs I cover</H2>
      {variant === "map" ? (
        <div style={{ marginTop: 20 }}><Photo label="Service area map" height={260} /></div>
      ) : (
        <div style={{ marginTop: 20, display: "flex", flexWrap: "wrap", gap: 10 }}>
          {SAMPLE.suburbs.map((s) => <Chip key={s}>{s}</Chip>)}
        </div>
      )}
    </Panel>
  );
}

export function ContactDetails() {
  return (
    <Panel tone="base" labelledBy="contact-title">
      <H2 id="contact-title">Contact</H2>
      <div style={{ marginTop: 20, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        <div><p style={{ margin: 0, fontSize: 13, color: "var(--st-sub)" }}>Phone</p><p style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 600 }}>{SAMPLE.phone}</p></div>
        <div><p style={{ margin: 0, fontSize: 13, color: "var(--st-sub)" }}>Email</p><p style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 600 }}>{SAMPLE.email}</p></div>
        <div><p style={{ margin: 0, fontSize: 13, color: "var(--st-sub)" }}>Address</p><p style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 600 }}>{SAMPLE.address}</p></div>
      </div>
    </Panel>
  );
}

export function ThankYou({ variant = "band" }: BlockProps) {
  return (
    <Panel tone="base" align="center">
      <div style={{ fontSize: 40 }} aria-hidden>✓</div>
      <H2>Thanks, we&apos;ll be in touch</H2>
      <Lede>{variant === "split" ? "We have your details and will reply within two hours." : "Your request is in. We reply the same day."}</Lede>
      <div style={{ marginTop: 20 }}><Btn href="#top">Back to home</Btn></div>
    </Panel>
  );
}

export function Booking({ variant = "split", tone = "surface" }: BlockProps) {
  return (
    <Panel tone={tone} labelledBy="booking-title">
      <H2 id="booking-title">Pick a time that suits you</H2>
      <div style={{ marginTop: 20, display: "grid", gridTemplateColumns: variant === "split" ? "minmax(0,1fr) minmax(0,1fr)" : "1fr", gap: 20 }}>
        <div>
          <p style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 600 }}>This week</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {["Mon 9:00", "Mon 13:00", "Tue 8:00", "Tue 11:00", "Wed 15:00", "Thu 9:00"].map((slot, i) => (
              <button key={slot} type="button" aria-pressed={i === 0} style={{ minHeight: 44, padding: "0 14px", borderRadius: "var(--st-chip-r, 10px)", border: `1px solid ${i === 0 ? "var(--st-brand)" : "var(--st-line)"}`, background: i === 0 ? "var(--st-brand)" : "transparent", color: i === 0 ? "var(--st-on-brand)" : "inherit", font: "inherit" }}>{slot}</button>
            ))}
          </div>
        </div>
        <Box>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Your details</p>
          <label style={{ display: "block", marginTop: 12, fontSize: 14 }}>Name<input aria-label="Name" style={inputStyle} /></label>
          <label style={{ display: "block", marginTop: 10, fontSize: 14 }}>Mobile<input aria-label="Mobile" inputMode="tel" style={inputStyle} /></label>
        </Box>
      </div>
    </Panel>
  );
}

export function PaymentOptions({ variant = "methods", tone = "base" }: BlockProps) {
  return (
    <Panel tone={tone} align="center" labelledBy="pay-title">
      <H2 id="pay-title">Ways to pay</H2>
      <div style={{ marginTop: 20, display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
        {SAMPLE.payments.map((p, i) => <Chip key={p}>{variant === "stages" ? `${i + 1}. ${p}` : p}</Chip>)}
      </div>
    </Panel>
  );
}

export function QuoteForm({ variant = "card", tone = "base", photos }: BlockProps) {
  return (
    <Panel tone={tone} labelledBy="quote-title">
      <H2 id="quote-title">Get a free quote</H2>
      <Lede>Tell us the job and we reply the same day.</Lede>
      <Box style={{ marginTop: 20, maxWidth: variant === "panel" ? 720 : 640 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <label style={{ fontSize: 14 }}>Name<input aria-label="Name" style={inputStyle} /></label>
          <label style={{ fontSize: 14 }}>Mobile<input aria-label="Mobile" inputMode="tel" style={inputStyle} /></label>
        </div>
        <label style={{ display: "block", marginTop: 12, fontSize: 14 }}>Suburb<input aria-label="Suburb" style={inputStyle} /></label>
        <label style={{ display: "block", marginTop: 12, fontSize: 14 }}>What needs doing?<textarea aria-label="Job details" rows={3} style={{ ...inputStyle, height: "auto", padding: 12 }} /></label>
        {photos ? <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--st-sub)" }}>You can add photos after sending.</p> : null}
        <div style={{ marginTop: 14 }}><Btn>Send request</Btn></div>
      </Box>
    </Panel>
  );
}

export function LinkGrid({ tone = "surface" }: BlockProps) {
  return (
    <Panel tone={tone}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        {["Blocked drains", "Hot water", "Leaks", "Bathrooms", "Seniors discount", "Emergency"].map((l) => (
          <a key={l} href="#quote" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 56, padding: "0 16px", borderRadius: "var(--st-card-r, 12px)", border: "1px solid var(--st-line)", color: "inherit", textDecoration: "none", fontSize: 15 }}>
            {l}<span aria-hidden>›</span>
          </a>
        ))}
      </div>
    </Panel>
  );
}

export function QuoteView({ variant = "card", tone = "surface" }: BlockProps) {
  return (
    <Panel tone={tone} labelledBy="quote-view-title">
      <H2 id="quote-view-title">Quote 1042</H2>
      <Box style={{ marginTop: 16, maxWidth: 640 }}>
        {SAMPLE.quoteLines.map(([label, value]) => (
          <div key={label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 15 }}>
            <span>{label}</span><span style={{ fontWeight: 500 }}>{value}</span>
          </div>
        ))}
        <Rule />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20, fontWeight: 600 }}>
          <span>Total</span><span>$297.00</span>
        </div>
        <div style={{ marginTop: 16 }}><Btn>Accept quote</Btn></div>
      </Box>
      {variant === "document" ? <p style={{ marginTop: 12, fontSize: 13, color: "var(--st-sub)" }}>GST included. Valid 30 days.</p> : null}
    </Panel>
  );
}

export function Offer() {
  return (
    <Panel tone="brand" align="center">
      <H2>$50 off your first job</H2>
      <Lede>Book before the end of the month and mention this offer.</Lede>
      <div style={{ marginTop: 20 }}><Btn kind="onDark" href="#book">Claim the offer</Btn></div>
    </Panel>
  );
}

const inputStyle: CSSProperties = {
  display: "block",
  width: "100%",
  height: 44,
  marginTop: 6,
  border: "1px solid var(--st-line, #C9C6BD)",
  borderRadius: 10,
  padding: "0 12px",
  font: "inherit",
  fontSize: 15,
  background: "var(--tm-surface, #FFFFFF)",
  color: "var(--tm-ink, #1A1A1A)",
  boxSizing: "border-box",
};

export const SITE_BLOCKS: Record<string, (props: BlockProps) => ReactElement> = {
  EmergencyBar,
  SiteHeader,
  SiteFooter,
  StickyCallBar,
  Hero,
  TrustBar,
  PriceList,
  Steps,
  TrackLive,
  Reviews,
  About,
  BookPay,
  RecentWork,
  BeforeAfter,
  Projects,
  Licences,
  Guarantee,
  ServiceArea,
  ContactDetails,
  ThankYou,
  Booking,
  PaymentOptions,
  QuoteForm,
  LinkGrid,
  QuoteView,
  Faq,
  Offer,
};

export type BlockMeta = { label: string; variants?: string[]; tones?: string[] };

export const SITE_META: Record<string, BlockMeta> = {
  EmergencyBar: { label: "Emergency bar", tones: ["dark", "brand"] },
  SiteHeader: { label: "Header", tones: ["base", "dark"] },
  SiteFooter: { label: "Footer", tones: ["dark", "base"] },
  StickyCallBar: { label: "Sticky call bar" },
  Hero: { label: "Hero", variants: ["split", "statement", "overlay", "swatch", "local", "trustPanel", "page"], tones: ["base", "surface", "dark"] },
  TrustBar: { label: "Trust bar", variants: ["ticks", "dots", "stats"], tones: ["base", "surface", "dark"] },
  PriceList: { label: "Price list", variants: ["rows", "grid", "tiles"], tones: ["base", "surface"] },
  Steps: { label: "Steps", variants: ["cards", "line", "photo"], tones: ["base", "surface", "dark"] },
  TrackLive: { label: "Track live", variants: ["live", "promo", "mapFirst"], tones: ["base", "surface"] },
  Reviews: { label: "Reviews", variants: ["cards", "score", "feature"], tones: ["surface", "dark", "base"] },
  About: { label: "About", tones: ["base", "surface"] },
  BookPay: { label: "Book and pay", tones: ["dark", "brand"] },
  RecentWork: { label: "Recent work", variants: ["grid", "pairs", "mosaic"], tones: ["base", "surface", "dark"] },
  BeforeAfter: { label: "Before and after", tones: ["base", "surface"] },
  Projects: { label: "Projects", tones: ["surface", "base"] },
  Licences: { label: "Licences", variants: ["cards", "rows"] },
  Guarantee: { label: "Guarantee", tones: ["base", "surface"] },
  ServiceArea: { label: "Service area", variants: ["chips", "map"], tones: ["base", "surface", "dark"] },
  ContactDetails: { label: "Contact details" },
  ThankYou: { label: "Thank you", variants: ["band", "centered", "split"] },
  Booking: { label: "Booking", variants: ["split", "stacked"], tones: ["surface"] },
  PaymentOptions: { label: "Payment options", variants: ["methods", "stages"], tones: ["base", "surface"] },
  QuoteForm: { label: "Quote form", variants: ["card", "band", "panel"], tones: ["base", "surface"] },
  LinkGrid: { label: "Link grid", tones: ["surface", "base"] },
  QuoteView: { label: "Quote view", variants: ["card", "document"], tones: ["surface"] },
  Faq: { label: "FAQ" },
  Offer: { label: "Offer" },
};

/** FAQ is separated so the <details> pattern stays in one place. */
export function Faq() {
  return (
    <Panel tone="base" labelledBy="faq-title">
      <H2 id="faq-title">Common questions</H2>
      <div style={{ marginTop: 16 }}>
        {SAMPLE.faqs.map(([q, a]) => (
          <details key={q} style={{ borderBottom: "1px solid var(--st-line)", padding: "14px 0" }}>
            <summary style={{ cursor: "pointer", fontWeight: 500, fontSize: 16 }}>{q}</summary>
            <p style={{ margin: "8px 0 0", color: "var(--st-sub)", fontSize: 15 }}>{a}</p>
          </details>
        ))}
      </div>
    </Panel>
  );
}
