const clock = document.querySelector('#displayClock');
function tick() { clock.textContent = new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date()); }
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]); }
async function update() {
  try {
    const response = await fetch('/api/display'); if (!response.ok) throw new Error('offline'); const calls = await response.json(); const root = document.querySelector('#displayCalls');
    root.innerHTML = calls.length ? calls.map((c, index) => `<article class="display-call ${index === 0 ? 'featured' : ''}"><div class="display-call-main"><small>${index === 0 ? 'คิวที่เรียกล่าสุด' : 'ช่องรับยา'}</small><h2>${esc(c.patientName)}</h2><span>โปรดรับบริการตามช่องที่แสดง</span></div><div class="display-channel"><small>ช่องรับยา</small><b>${esc(c.channel || '—')}</b></div></article>`).join('') : '<div class="display-empty"><span>◷</span><b>ยินดีต้อนรับ</b><small>รอเรียกคิวถัดไป</small></div>';
  } catch { document.querySelector('#displayCalls').innerHTML = '<div class="display-empty"><span>⌁</span><b>กำลังเชื่อมต่อระบบ</b><small>กรุณารอสักครู่</small></div>'; }
}
tick(); setInterval(tick, 15000); update(); setInterval(update, 5000);
