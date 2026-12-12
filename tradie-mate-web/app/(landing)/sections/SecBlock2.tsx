import Image from "next/image";
import s from "../landing.module.css";

export function SecBlock2() {
  return (
<section style={{ padding: '32px 0 0' }}>
    <div className={s.wrap}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px 24px' }}>
        <span className={s.muted} style={{ fontSize: '13px', fontWeight: '500', letterSpacing: '0.6px' }}>WORKS WITH</span>
        <div className={s.lgrow}><div className={s.lg}><Image src='/landing/logos/xero.png' alt='Xero' width={84} height={28} style={{ width: '84px', height: '28px', objectFit: 'contain', display: 'block' }} /></div><div className={s.lg}><Image src='/landing/logos/stripe-wordmark.png' alt='Stripe' width={84} height={28} style={{ width: '84px', height: '28px', objectFit: 'contain', display: 'block' }} /></div><div className={s.lg}><Image src='/landing/logos/apple-pay.png' alt='Apple Pay' width={84} height={28} style={{ width: '84px', height: '28px', objectFit: 'contain', display: 'block' }} /></div><div className={s.lg}><Image src='/landing/logos/google-pay.png' alt='Google Pay' width={84} height={28} style={{ width: '84px', height: '28px', objectFit: 'contain', display: 'block' }} /></div><div className={s.lg}><Image src='/landing/logos/payid.png' alt='PayID' width={84} height={28} style={{ width: '84px', height: '28px', objectFit: 'contain', display: 'block' }} /></div><div className={s.lg}><Image src='/landing/logos/visa.png' alt='Visa' width={84} height={28} style={{ width: '84px', height: '28px', objectFit: 'contain', display: 'block' }} /></div><div className={s.lg}><Image src='/landing/logos/mastercard.png' alt='Mastercard' width={84} height={28} style={{ width: '84px', height: '28px', objectFit: 'contain', display: 'block' }} /></div></div>
      </div>
    </div>
  </section>
  );
}
