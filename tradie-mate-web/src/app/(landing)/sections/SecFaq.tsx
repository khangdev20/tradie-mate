import s from "../landing.module.css";

export function SecFaq() {
  return (
<section id='faq' style={{ padding: '0 0 64px' }}>
    <div className={s.wrap}>
      <h2 className={s.h2} style={{ marginBottom: '32px' }}>FAQ</h2>
      <div style={{ maxWidth: '860px' }}><svg viewBox='0 0 400 10' preserveAspectRatio='none' aria-hidden='true' style={{ display: 'block', width: '100%', height: '10px' }}><polygon points='0.0,0 21.1,10 42.1,0 63.2,10 84.2,0 105.2,10 126.3,0 147.3,10 168.4,0 189.5,10 210.5,0 231.6,10 252.6,0 273.7,10 294.7,0 315.8,10 336.8,0 357.9,10 378.9,0 399.9,10 400,10 0,10' fill='#fff' /></svg><div style={{ background: '#fff', padding: '8px 32px' }}><div className={s.faq}>
        <details open>
          <summary><span>Does TradieMate employ tradies or send them to jobs?</span><svg width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d='m6 15 6-6 6 6' /></svg></summary>
          <p>No. TradieMate is software that connects independent tradies and their customers. Tradies choose their own jobs and are responsible for their own work.</p>
        </details>
        <details open>
          <summary><span>Who holds my customers&apos; money?</span><svg width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d='m6 15 6-6 6 6' /></svg></summary>
          <p>Nobody but your bank: payments go through Stripe straight to your account, TradieMate never holds funds.</p>
        </details>
        <details open>
          <summary><span>Do I need an ABN and licence?</span><svg width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d='m6 15 6-6 6 6' /></svg></summary>
          <p>Yes. You run your own business, so we check your ABN, trade licence and insurance documents before your profile goes live.</p>
        </details>
        <details open>
          <summary><span>Does it work without signal?</span><svg width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d='m6 15 6-6 6 6' /></svg></summary>
          <p>Yes, jobs, invoices and signatures work offline and sync later.</p>
        </details>
      </div></div><svg viewBox='0 0 400 10' preserveAspectRatio='none' aria-hidden='true' style={{ display: 'block', width: '100%', height: '10px' }}><polygon points='0.0,10 21.1,0 42.1,10 63.2,0 84.2,10 105.2,0 126.3,10 147.3,0 168.4,10 189.5,0 210.5,10 231.6,0 252.6,10 273.7,0 294.7,10 315.8,0 336.8,10 357.9,0 378.9,10 399.9,0 400,0 0,0' fill='#fff' /></svg></div>
    </div>
  </section>
  );
}
