// TradieMate landing page, rebuilt as real React/Next.js components.
// Markup/styles ported from design/Landing.dc.html (the product design file) to match it
// exactly; each top-level block is its own JSX component in ./sections.
import type { Metadata } from "next";
import s from "./landing.module.css";
import { Header } from "./sections/Header";
import { SecBlock1 } from "./sections/SecBlock1";
import { SecBlock2 } from "./sections/SecBlock2";
import { SecWhat } from "./sections/SecWhat";
import { SecApp } from "./sections/SecApp";
import { SecArrival } from "./sections/SecArrival";
import { SecCollect } from "./sections/SecCollect";
import { SecPayments } from "./sections/SecPayments";
import { SecTaxtime } from "./sections/SecTaxtime";
import { SecHow } from "./sections/SecHow";
import { SecFeatures } from "./sections/SecFeatures";
import { SecBlock11 } from "./sections/SecBlock11";
import { SecTrust } from "./sections/SecTrust";
import { SecPricing } from "./sections/SecPricing";
import { SecFaq } from "./sections/SecFaq";
import { SecCta } from "./sections/SecCta";
import { Footer } from "./sections/Footer";

export const metadata: Metadata = {
  title: "TradieMate | Knock off at 4. The paperwork\u2019s already done.",
  description:
    "Job, invoice and tax software for independent Australian tradies. Send the invoice from the driveway, take the payment on the spot, every job lands in Xero.",
};

export default function Home() {
  return (
    <div className={s.page} style={{ width: "100%", minHeight: "11200px" }}>
      <Header />
      <SecBlock1 />
      <SecBlock2 />
      <SecWhat />
      <SecApp />
      <SecArrival />
      <SecCollect />
      <SecPayments />
      <SecTaxtime />
      <SecHow />
      <SecFeatures />
      <SecBlock11 />
      <SecTrust />
      <SecPricing />
      <SecFaq />
      <SecCta />
      <Footer />
    </div>
  );
}
