import { AppleLogo, GooglePlayLogo } from "@/components/icons";

export default function CTA() {
  return (
    <section id="cta" className="py-20 md:py-24 px-page-mobile md:px-page bg-cta-dark text-white">
      <div className="max-w-3xl mx-auto text-center">
        <h2 className="text-display mb-4">
          Ready to take control of your work day?
        </h2>
        <p className="text-[17px] leading-relaxed text-white/80 mb-10">
          Jobs, invoices and getting paid, all in one app built for Aussie
          tradies. Free to start — no credit card required.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-4">
          <a
            href="https://apps.apple.com/au"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-white btn-lg store-btn"
          >
            <AppleLogo size={22} />
            <span className="store-txt">
              <small>Download on the</small>
              <strong>App Store</strong>
            </span>
          </a>
          <a
            href="https://play.google.com/store"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ow btn-lg store-btn"
          >
            <GooglePlayLogo size={20} />
            <span className="store-txt">
              <small>Get it on</small>
              <strong>Google Play</strong>
            </span>
          </a>
        </div>
        <p className="text-caption text-white/60 mt-8">
          7-day free trial on Solo · Cancel anytime ·{" "}
          <a
            href="mailto:hello@tradiemate.com.au"
            className="underline underline-offset-2 hover:text-white transition-colors"
          >
            Book a demo
          </a>
        </p>
      </div>
    </section>
  );
}
