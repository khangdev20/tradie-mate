import Image from "next/image";
import { Icon } from "@/components/icons";

const FEATURES = [
  {
    kicker: "Control room",
    title: "Smart dashboard that runs on your day",
    copy: "One-tap navigation to your next site, an at-a-glance schedule, and a job list that updates itself. TradieMate works fully offline and syncs automatically when you're back in range.",
    points: ["One-tap job navigation", "Full offline mode support", "Auto-sync when back in range"],
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuAAuJlJqS1sXa8CcSO9sJVpWtvi25Ws0QjDyfMTyeMrbMlfbH4g5RXcVMJdIy8DA9fhuOKzgiFa5vl-HS40A7QsSzfbCI3CjZFSU3OPAQCXPVWPv1rlO9-wSesOS7Jgi4sPklmKMrq4PALob7cpmJ2ee9PJ14q4RUXS-4sxnMobVTlkDvzqnR866RUdv9pzAefz2RG0dCbISkI4ncUBJQ6dCIYwmED3tA3Lmhx0ExeKfV79uvJfvsqyJAYYkwbpXYUBrpzzaN5kixk",
    alt: "Technician using tablet",
  },
  {
    kicker: "Customer trust",
    title: "Live tracking your customers can see",
    copy: "Give your customers peace of mind with real-time arrival updates and an ETA they can follow. Verified licences and insurance show you're the pro they expected.",
    points: ["Fewer “where are you?” calls", "Real-time GPS arrivals", "Verified licence & insurance badges"],
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuBUBGC0c3hwj5ztwG4zdxPLS_him-JYB0OQi7IG7xVYVoP41Rn33q-Rhw83po7VjQlXhf_uX1mPQtEVW_zK9DZjet6G--LMs9bF_-esRAwIQdQU6WmOCBaiZHVocFQ-qDVA_X70YmfUtfT8EGJDVBMcHpGzEAvcAlviSl8ZEacye2kHAWfcWNkbmTnx9UgzrnEYp-HkngRIyzm-WLtUYA9ybSn9r3Lb9uTJ6ohxAX6Lahn2lhwnzc0Qxizf2i3iU50iaAQcipSnSLM",
    alt: "Customer watching live tracking",
  },
  {
    kicker: "Get paid",
    title: "Invoicing and payments that finish the job",
    copy: "GST is calculated automatically on every quote and invoice. Collect on-site with tap-to-pay, email professional PDFs in seconds, and sync straight to Xero for bookkeeping.",
    points: ["Digital signature capture", "Tap-to-pay on site", "Direct Xero sync"],
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuAq9Up6pgg7s_urXahedJ3Bvpk_47NWiLZXfdHbu_cMspVuiXhbrGJm5lYt2YcO6LUECFohrRo3Pdy9L5uxgG4pQT11BuFWZqM-DY-yBhcIZORl1H-rvLJUjy3xZwRn3-XN_XXSU3ZkHNJNiXulLJgQcHQ1Upv1pz3uIE2FPcUfpT6vXOA8Snex5ofuywmWYzecn2IV1RtSeWAHdY65ot_MQB9ppOu9et3wRjfWk18U0ypEcMe0y_knL1KTBjvD0onoeqgfvSBZJZ0",
    alt: "Invoice ready to send",
  },
];

export default function Features() {
  return (
    <section id="features" className="py-20 md:py-24 px-page-mobile md:px-page">
      <div className="max-w-6xl mx-auto space-y-24 md:space-y-28">
        {FEATURES.map((feature, index) => (
          <div
            key={feature.title}
            className={`flex flex-col ${index % 2 === 1 ? "lg:flex-row-reverse" : "lg:flex-row"} items-center gap-12 lg:gap-20`}
          >
            <div className="flex-1">
              <span className="section-label mb-3">{feature.kicker}</span>
              <h3 className="text-title text-ink mb-4">{feature.title}</h3>
              <p className="text-[16px] leading-relaxed text-ink-muted mb-6">{feature.copy}</p>
              <ul className="space-y-3">
                {feature.points.map((point) => (
                  <li key={point} className="flex items-start gap-3 text-item text-ink">
                    <span className="flex text-ok mt-0.5">
                      <Icon name="check-circle" size={18} />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex-1 w-full">
              <div className="card p-2">
                <Image
                  src={feature.image}
                  alt={feature.alt}
                  width={600}
                  height={400}
                  className="w-full h-80 object-cover rounded-[8px]"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
