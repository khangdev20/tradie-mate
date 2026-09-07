import Link from "next/link";
import { Icon, AppleLogo, GooglePlayLogo } from "@/components/icons";

const PRODUCT_LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/enterprise", label: "Enterprise" },
];

export default function Footer() {
  return (
    <footer className="bg-base w-full border-t border-line">
      <div className="px-page-mobile md:px-page py-16 w-full max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between gap-10">
          <div className="max-w-xs">
            <div className="flex items-center gap-2 font-semibold text-[18px] tracking-tight text-ink mb-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-sm bg-cta text-white">
                <Icon name="wrench" size={18} />
              </span>
              TradieMate
            </div>
            <p className="text-body text-ink-muted">
              Built for the working day. Manage jobs, get paid fast, and look
              professional — from your pocket.
            </p>
            <p className="text-caption text-stone mt-4">
              © 2026 TradieMate. Australian Owned.
              <br />
              ABN 12 345 678 910.
            </p>
          </div>

          <div className="flex gap-16">
            <div>
              <div className="section-label mb-4">Product</div>
              <ul className="space-y-3">
                {PRODUCT_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-body text-ink-muted hover:text-cta transition-colors">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="section-label mb-4">Support</div>
              <ul className="space-y-3">
                <li>
                  <Link href="mailto:support@tradiemate.com.au" className="text-body text-ink-muted hover:text-cta transition-colors">
                    Contact support
                  </Link>
                </li>
                <li>
                  <Link href="#" className="text-body text-ink-muted hover:text-cta transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="#" className="text-body text-ink-muted hover:text-cta transition-colors">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-line flex flex-col sm:flex-row justify-between gap-4">
          <div className="flex items-center gap-6 text-caption text-stone">
            <span>NSW · VIC · QLD · WA · SA</span>
          </div>
          <div className="flex items-center gap-6">
            <a
              href="https://apps.apple.com/au"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-stone hover:text-ink transition-colors"
            >
              <AppleLogo size={15} />
              <span className="text-caption">App Store</span>
            </a>
            <a
              href="https://play.google.com/store"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-stone hover:text-ink transition-colors"
            >
              <GooglePlayLogo size={14} />
              <span className="text-caption">Google Play</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
