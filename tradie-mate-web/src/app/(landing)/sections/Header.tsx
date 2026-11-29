import Link from "next/link";
import s from "../landing.module.css";

export function Header() {
  return (
<header className={s.header}>
    <div className={s.wrap} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: '80px', flexWrap: 'wrap', gap: '12px' }}>
      <div style={{ fontSize: '20px', fontWeight: '600', letterSpacing: '-0.4px' }}>TradieMate</div>
      <nav className={s.nav} aria-label='Primary' style={{ display: 'flex', alignItems: 'center', gap: '32px', flexWrap: 'wrap' }}>
        <Link href='/marketplace'>Find a tradie</Link><Link href='#how'>How it works</Link><Link href='#pricing'>Pricing</Link><Link href='#faq'>FAQ</Link>
        <Link className={s.btn + " " + s.btnP} href='/join' style={{ minHeight: '44px', padding: '0 20px', fontSize: '15px', color: '#fff' }}>Get early access</Link>
      </nav>
    </div>
  </header>
  );
}
