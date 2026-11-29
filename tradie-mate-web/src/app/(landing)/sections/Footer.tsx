import Link from "next/link";
import s from "../landing.module.css";

export function Footer() {
  return (
<footer style={{ borderTop: '1px solid #E8E6E0', padding: '32px 0 40px' }}>
    <div className={s.wrap} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '24px', fontSize: '15px' }}>
      <div style={{ maxWidth: '520px' }}>
        <div style={{ fontWeight: '600' }}>TradieMate</div>
        <div className={s.muted} style={{ fontSize: '14px', marginTop: '4px' }}>TradieMate is a software platform. Tradies are independent businesses.</div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '28px' }}>
        <div className={s.flinks}><Link href='/marketplace'>Find a tradie</Link><Link href='#'>Privacy</Link><Link href='#'>Terms</Link><Link href='#'>Contact</Link></div>
        <div className={s.muted} style={{ fontSize: '14px' }}>Made in Brisbane</div>
      </div>
    </div>
  </footer>
  );
}
