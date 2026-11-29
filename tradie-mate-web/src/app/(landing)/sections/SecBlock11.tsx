import s from "../landing.module.css";

export function SecBlock11() {
  return (
<section style={{ padding: '0 0 64px' }}>
    <div className={s.wrap}>
      <div style={{ background: '#fff', border: '1px dashed #C9C6BD', borderRadius: '16px', padding: '32px', boxSizing: 'border-box', position: 'relative' }}><div style={{ position: 'absolute', right: '28px', top: '-14px', transform: 'rotate(-6deg)', border: '2px solid #2E6B45', color: '#2E6B45', background: '#fff', borderRadius: '8px', padding: '5px 10px', fontSize: '12px', fontWeight: '600', letterSpacing: '1px', lineHeight: '1' }}>INDEPENDENT</div>
        <h3 style={{ fontSize: '24px', fontWeight: '600', letterSpacing: '-0.6px' }}>You&apos;re your own boss</h3>
        <p className={s.muted} style={{ fontSize: '16px', marginTop: '8px', maxWidth: '820px' }}>You run your own business. TradieMate gives you the tools. We don&apos;t employ you, send you jobs or guarantee work, and your customers pay you directly.</p>
      </div>
    </div>
  </section>
  );
}
