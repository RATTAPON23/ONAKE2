const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = { user: null, settings: null, opd: [], ipd: [], selected: null, page: 'dashboard' };
const labels = { dashboard: 'ภาพรวม', opd: 'คิวผู้ป่วยนอก', ipd: 'ผู้ป่วยใน', search: 'ค้นหาผู้ป่วย', 'med-error': 'บันทึก Med Error', settings: 'ตั้งค่าจุดบริการ' };
const medErrorDetails = {
  1: [['A1','สั่งยาไม่มีข้อบ่งชี้/มีข้อห้าม/ไม่ตรงกับการวินิจฉัย'],['A2','สั่งยาที่ผู้ป่วยมีประวัติแพ้ยา'],['A3','สั่งยาในขนาดมากหรือน้อยเกินไป'],['A4','ยามีปฏิกิริยาต่อกันหรือกับยาเดิม'],['A5','คำสั่งยาไม่ครบถ้วนหรือคลาดเคลื่อน'],['A6','สั่งยาซ้ำซ้อน/ซ้ำรายการ'],['A7','สั่งยาไม่ตรงกับผู้ป่วย']],
  2: [['B1','จัดยาผิดชนิด/ขนาด/ความแรง'],['B2','จัดยาผิดรูปแบบ'],['B3','จัดยาผิดปริมาณ'],['B4','จัดยาไม่ครบ/เกินรายการ/จัดยาที่ไม่ได้สั่ง'],['B5','จัดยาหมดอายุ/เสื่อมสภาพ'],['B6','พิมพ์ฉลากคลาดเคลื่อน'],['B7','ติดฉลากยาผิด/สลับยา'],['B8','ระบุชนิดหรือปริมาณยาคลาดเคลื่อน'],['B9','คัดลอกรายการยาคลาดเคลื่อน']],
  3: [['C1','จ่ายยาผิดคน'],['C2','จ่ายยาผิดชนิด/ความแรง/ขนาด'],['C3','จ่ายยาผิดรูปแบบ'],['C4','จ่ายยาผิดปริมาณ'],['C5','จ่ายยาที่ฉลากผิด/สลับยา'],['C6','จ่ายยาไม่ครบ/เกินรายการ'],['C7','ไม่ให้คำแนะนำการใช้ยาที่เหมาะสม'],['C8','จ่ายยาหมดอายุ/เสื่อมสภาพ']],
  4: [['D1','ให้ยาผู้ป่วยผิดคน'],['D2','ให้ยาไม่ครบ'],['D3','ให้ยาผิดชนิด/ขนาด/รูปแบบ'],['D4','ให้ยาผิด Route/ตำแหน่ง'],['D5','ให้ยาในอัตราเร็วไม่ถูกต้อง'],['D6','ให้ยาที่ผู้สั่งไม่ได้สั่ง'],['D7','ให้ยามากกว่าจำนวนครั้งที่สั่ง'],['D8','ให้ยาผิดเทคนิค/เตรียมยาคลาดเคลื่อน'],['D9','ให้ยาผิดเวลา'],['D10','ลงลายมือชื่อให้ยาคลาดเคลื่อน']]
};
let toastTimer;
let usageSearchTimer;
let drugSearchTimer;

function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function dateText(value) { if (!value) return '—'; const date = new Date(String(value).replace(' ', 'T')); return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium' }).format(date); }
function timeText(value) { if (!value) return '—'; return String(value).slice(0, 5); }
function localDateInput() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function formData(form) { return Object.fromEntries(new FormData(form).entries()); }
async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  const type = response.headers.get('content-type') || '';
  const result = type.includes('application/json') ? await response.json() : await response.text();
  if (response.status === 401 && !url.endsWith('/auth/login')) showLogin();
  if (!response.ok) throw new Error(result?.error || 'ทำรายการไม่สำเร็จ');
  return result;
}
function toast(message, type = 'success') { const node = $('#toast'); node.textContent = message; node.className = `toast visible ${type}`; clearTimeout(toastTimer); toastTimer = setTimeout(() => node.className = 'toast', 3200); }
function showLogin() { $('#appView').classList.add('hidden'); $('#loginView').classList.remove('hidden'); }
function showApp(user) {
  state.user = user; $('#loginView').classList.add('hidden'); $('#appView').classList.remove('hidden');
  $('#userName').textContent = user.demo ? 'ผู้ทดสอบ (DEMO)' : (user.name || user.loginname); $('#welcomeName').textContent = user.name || user.loginname;
  $('#userAvatar').textContent = (user.name || user.loginname || 'น').slice(0, 1); $('#userWorkstation').textContent = `จุดบริการ ${user.channel || 'ยังไม่ระบุ'}`;
  $('#medErrorReporter').textContent = user.name || user.loginname; $('#todayText').textContent = new Intl.DateTimeFormat('th-TH', { dateStyle: 'full' }).format(new Date());
  $('#footerYear').textContent = new Date().getFullYear() + 543;
  loadDashboard();
}
function setPage(page) {
  if (!labels[page]) page = 'dashboard'; state.page = page;
  $$('.page').forEach((node) => node.classList.add('hidden'));
  $(`#${page.replace('-', '-') }Page`).classList.remove('hidden');
  $$('.nav-link[data-page]').forEach((link) => link.classList.toggle('active', link.dataset.page === page));
  $('#pageCrumb').textContent = labels[page];
  if (page === 'opd') loadOpd(); if (page === 'ipd') loadIpd(); if (page === 'settings') loadSettings();
}
function displayStatus(row) { return row.drugallergy ? '<span class="badge danger">แพ้ยา</span>' : '<span class="badge neutral">รอรับบริการ</span>'; }
function rowButton(row, type = 'opd') {
  const id = type === 'ipd' ? row.an : row.oqueue;
  const date = type === 'ipd' ? dateText(row.regdate) : timeText(row.vsttime);
  const side = type === 'ipd' ? `<span class="badge blue-badge">${escapeHtml(row.wardName || 'ผู้ป่วยใน')}</span>` : displayStatus(row);
  return `<tr><td><span class="queue-number">${escapeHtml(id || '—')}</span></td><td><button class="patient-link" data-hn="${escapeHtml(row.hn)}">${escapeHtml(row.patientName)}</button>${row.drugallergy ? '<span class="allergy-dot" title="มีประวัติแพ้ยา">!</span>' : ''}</td><td class="mono">${escapeHtml(row.hn)}</td><td>${escapeHtml(date)}</td><td>${side}</td><td><button class="row-action" data-hn="${escapeHtml(row.hn)}" aria-label="ดูข้อมูลผู้ป่วย">→</button></td></tr>`;
}
async function loadOpd() {
  const body = $('#opdRows'); body.innerHTML = '<tr><td colspan="6" class="loading">กำลังโหลดคิว...</td></tr>';
  try { state.opd = await request(`/api/queue/opd?channel=${encodeURIComponent(state.user?.channel || '')}`); renderOpd(); }
  catch (error) { body.innerHTML = `<tr><td colspan="6" class="empty-cell">${escapeHtml(error.message)}</td></tr>`; }
}
function renderOpd() {
  const filter = ($('#opdFilter')?.value || '').trim().toLowerCase();
  const rows = state.opd.filter((r) => `${r.patientName} ${r.hn} ${r.oqueue}`.toLowerCase().includes(filter));
  $('#opdRows').innerHTML = rows.length ? rows.map((r) => rowButton(r)).join('') : '<tr><td colspan="6" class="empty-cell">ไม่พบรายการคิววันนี้</td></tr>';
  $('#opdTotal').textContent = `${rows.length} รายการ`;
  $('#opdCount').textContent = state.opd.length;
  $('#dashboardQueue').innerHTML = state.opd.slice(0, 5).map((row) => `<button class="preview-row" data-hn="${escapeHtml(row.hn)}"><span class="queue-number">${escapeHtml(row.oqueue || '—')}</span><span class="preview-person"><b>${escapeHtml(row.patientName)}</b><small>HN ${escapeHtml(row.hn)} · ${escapeHtml(timeText(row.vsttime))}</small></span><span class="preview-arrow">→</span></button>`).join('') || '<div class="empty-cell">ยังไม่มีคิวผู้ป่วยนอกวันนี้</div>';
  state.nextCandidate = state.opd[0] || null;
  $('#callNextBtn').disabled = !state.nextCandidate;
}
async function loadIpd() {
  const body = $('#ipdRows'); body.innerHTML = '<tr><td colspan="6" class="loading">กำลังโหลด...</td></tr>';
  try { state.ipd = await request('/api/queue/ipd'); $('#statIpd').textContent = state.ipd.length; body.innerHTML = state.ipd.length ? state.ipd.map((r) => rowButton(r, 'ipd')).join('') : '<tr><td colspan="6" class="empty-cell">ไม่พบผู้ป่วยในที่กำลังรักษา</td></tr>'; }
  catch (error) { body.innerHTML = `<tr><td colspan="6" class="empty-cell">${escapeHtml(error.message)}</td></tr>`; }
}
async function loadDashboard() {
  try {
    await Promise.all([loadOpd(), loadIpd()]);
    const next = await request('/api/calls/next'); $('#statOpd').textContent = state.opd.length;
    if (next) { $('#statCall').textContent = next.ptname_call || next.hn; $('#statChannel').textContent = `ช่องรับยา ${next.call_chanel || '—'}`; $('#nextCallCard').innerHTML = `<span class="call-avatar">${escapeHtml((next.ptname_call || 'คิว').slice(0,1))}</span><b>${escapeHtml(next.ptname_call || 'ผู้ป่วย')}</b><span>HN ${escapeHtml(next.hn)} · ช่อง ${escapeHtml(next.call_chanel || '—')}</span>`; }
    else { $('#statCall').textContent = 'ยังไม่มีคิว'; $('#statChannel').textContent = 'พร้อมเรียกคิว'; $('#nextCallCard').innerHTML = '<span class="empty-ring">↗</span><b>ยังไม่มีคิวรอเรียก</b><span>เลือกผู้ป่วยจากรายการคิว</span>'; }
  } catch (error) { toast(error.message, 'error'); }
  checkHealth();
}
async function searchPatients(query, target) {
  const q = query.trim(); if (q.length < 2) { target.innerHTML = '<div class="quiet-empty">กรอกคำค้นหาอย่างน้อย 2 ตัวอักษร</div>'; return; }
  target.innerHTML = '<div class="loading">กำลังค้นหา...</div>';
  try { const rows = await request(`/api/patients/search?q=${encodeURIComponent(q)}`); target.innerHTML = rows.length ? rows.map((r) => `<button class="search-result" data-hn="${escapeHtml(r.hn)}"><span class="result-avatar">${escapeHtml((r.patientName || 'ผ').slice(0,1))}</span><span class="result-details"><b>${escapeHtml(r.patientName)}</b><small>HN ${escapeHtml(r.hn)}${r.oqueue ? ` · คิว ${escapeHtml(r.oqueue)}` : ''}${r.an ? ` · AN ${escapeHtml(r.an)}` : ''}</small></span>${r.drugallergy ? '<span class="badge danger">แพ้ยา</span>' : ''}<span class="preview-arrow">→</span></button>`).join('') : '<div class="quiet-empty">ไม่พบข้อมูลที่ตรงกับคำค้น</div>'; }
  catch (error) { target.innerHTML = `<div class="quiet-empty">${escapeHtml(error.message)}</div>`; }
}
function showModal() { $('#patientModal').classList.remove('hidden'); document.body.classList.add('modal-open'); }
function closeModal() { $('#patientModal').classList.add('hidden'); document.body.classList.remove('modal-open'); }
async function openPatient(hn) {
  showModal(); $('#patientDetail').innerHTML = '<div class="loading">กำลังโหลดข้อมูลผู้ป่วย...</div>';
  try {
    const data = await request(`/api/patients/${encodeURIComponent(hn)}`); state.selected = data;
    const p = data.patient; const fullName = `${p.pname || ''}${p.fname || ''} ${p.lname || ''}`.trim();
    const age = p.birthday ? Math.max(0, new Date().getFullYear() - new Date(p.birthday).getFullYear()) : null;
    const allergies = data.allergies.length ? data.allergies.map((a) => `<div class="allergy-item"><b>${escapeHtml(a.agent || 'ไม่ระบุชื่อยา')}</b><span>${escapeHtml(a.symptom || 'ไม่ระบุอาการ')}</span></div>`).join('') : '<div class="safe-allergy">ไม่พบข้อมูลประวัติแพ้ยา</div>';
    const visits = data.visits.length ? data.visits.slice(0, 8).map((v) => `<div class="timeline-item"><span class="timeline-dot"></span><div><b>${escapeHtml(dateText(v.vstdate))}</b><p>${escapeHtml(v.symptom || 'เข้ารับบริการ')}</p>${v.diagnosis ? `<small>วินิจฉัย: ${escapeHtml(v.diagnosis)}</small><br>` : ''}<small>คิว ${escapeHtml(v.oqueue || '—')} · ${escapeHtml(timeText(v.vsttime))}</small><button class="link-button inline" data-prescription="${escapeHtml(v.vn)}" data-hn="${escapeHtml(hn)}">ดูรายการยา</button></div></div>`).join('') : '<div class="quiet-empty">ยังไม่มีประวัติรับบริการ</div>';
    const appointments = data.appointments.length ? data.appointments.map((a) => `<div class="appointment-item"><span>วันที่นัด</span><b>${escapeHtml(dateText(a.nextdate))}</b><p>${escapeHtml(a.note || '')} ${a.doctorName ? `· ${escapeHtml(a.doctorName)}` : ''}</p></div>`).join('') : '<div class="muted">ไม่มีวันนัดล่วงหน้า</div>';
    $('#patientModalTitle').textContent = fullName || 'ข้อมูลผู้ป่วย';
    const todaysVisit = data.visits.find((v) => String(v.vstdate).slice(0, 10) === localDateInput());
    const dispenseVisit = todaysVisit || (data.activeIpd ? { vn: data.activeIpd.vn, vstdate: data.activeIpd.regdate, vsttime: data.activeIpd.regtime } : null);
    $('#patientDetail').innerHTML = `<div class="patient-summary"><div class="patient-avatar">${escapeHtml((p.fname || 'ผ').slice(0,1))}</div><div class="patient-primary"><span class="eyebrow green">PATIENT PROFILE</span><h3>${escapeHtml(fullName)}</h3><div class="patient-meta"><span>HN <b>${escapeHtml(p.hn)}</b></span><span>${age === null ? 'ไม่ระบุอายุ' : `${age} ปี`}</span><span>${escapeHtml(p.pttypeName || 'ไม่ระบุสิทธิ')}</span></div></div><div class="patient-actions"><button class="button secondary" id="recordDispenseBtn" ${dispenseVisit ? '' : 'disabled'}>บันทึกจ่ายยา</button><button class="button primary" id="callPatientBtn">เรียกคิว <span>↗</span></button></div></div>${data.activeIpd ? `<div class="notice"><b>กำลังรักษาใน ${escapeHtml(data.activeIpd.wardName || 'ผู้ป่วยใน')}</b><span>AN ${escapeHtml(data.activeIpd.an)}</span></div>` : ''}<div class="detail-grid"><section class="detail-section allergy-section"><div class="detail-heading"><b>ประวัติแพ้ยา</b><span class="badge ${data.allergies.length ? 'danger' : 'success'}">${data.allergies.length ? `${data.allergies.length} รายการ` : 'ปลอดภัย'}</span></div>${allergies}</section><section class="detail-section"><div class="detail-heading"><b>ข้อมูลติดต่อ</b></div><p class="contact-line">⌖ ${escapeHtml(p.informaddr || 'ไม่ระบุที่อยู่')}</p><p class="contact-line">☎ ${escapeHtml(p.informtel || 'ไม่ระบุเบอร์โทร')}</p></section><section class="detail-section"><div class="detail-heading"><b>ประวัติรับบริการ</b><span class="muted">ล่าสุด</span></div><div class="timeline">${visits}</div></section><section class="detail-section"><div class="detail-heading"><b>นัดหมายล่วงหน้า</b></div>${appointments}</section></div><div id="prescriptionPanel" class="prescription-panel hidden"></div>`;
    $('#callPatientBtn').addEventListener('click', () => callPatient({ hn: p.hn, vn: data.visits[0]?.vn, patientName: fullName, displayName: `${p.pname || ''}${p.fname || ''} ${String(p.lname || '').slice(0,3)}xxx`, channel: state.user?.channel }));
    if (dispenseVisit) $('#recordDispenseBtn').addEventListener('click', async () => {
      try { await request('/api/dispensing', { method: 'POST', body: JSON.stringify({ hn: p.hn, vn: dispenseVisit.vn, vstdate: dispenseVisit.vstdate, vsttime: dispenseVisit.vsttime, calltime: null, pharmacy: state.user?.loginname }) }); toast('บันทึกเวลาจ่ายยาแล้ว'); }
      catch (error) { toast(error.message, 'error'); }
    });
  } catch (error) { $('#patientDetail').innerHTML = `<div class="quiet-empty">${escapeHtml(error.message)}</div>`; }
}
async function loadPrescription(hn, vn, button) {
  const panel = $('#prescriptionPanel'); if (!panel) return;
  if (button) { button.disabled = true; button.textContent = 'กำลังโหลดรายการยา...'; }
  try {
    const rows = await request(`/api/patients/${encodeURIComponent(hn)}/prescriptions/${encodeURIComponent(vn)}`);
    panel.dataset.hn = hn; panel.dataset.vn = vn; panel.classList.remove('hidden');
    panel.innerHTML = `<div class="detail-heading"><b>รายการยาที่จ่าย</b><button class="icon-button small-icon" data-close-rx>×</button></div>${rows.length ? rows.map((r) => `<div class="drug-row"><div class="drug-description"><b>${escapeHtml(r.drugName || r.icode)} ${escapeHtml(r.strength || '')}</b><small>${escapeHtml(r.usageName || r.sp_use || 'ไม่ระบุวิธีใช้')}</small><button type="button" class="link-button inline" data-edit-usage>แก้ไขวิธีใช้</button><div class="usage-editor hidden"><input type="search" data-usage-search placeholder="ค้นหาวิธีใช้ยา"><div class="usage-options"></div><button type="button" class="button secondary save-usage" data-guid="${escapeHtml(r.hos_guid)}" disabled>บันทึกวิธีใช้</button></div></div><span>${escapeHtml(r.qty)} ${escapeHtml(r.units || '')}</span></div>`).join('') : '<div class="quiet-empty">ไม่พบรายการยาในครั้งนี้</div>'}`;
  } catch (error) { panel.innerHTML = `<div class="quiet-empty">${escapeHtml(error.message)}</div>`; }
  if (button) { button.disabled = false; button.textContent = 'ดูรายการยา'; }
}
async function callPatient(person) {
  try {
    await request('/api/calls', { method: 'POST', body: JSON.stringify(person) });
    const utterance = new SpeechSynthesisUtterance(`ขอเชิญคุณ ${person.displayName || person.patientName || ''} รับยาที่ช่อง ${person.channel || ''}`); utterance.lang = 'th-TH'; window.speechSynthesis?.speak(utterance);
    toast(`เรียก ${person.patientName || person.displayName || person.hn} แล้ว`); closeModal(); loadDashboard();
  } catch (error) { toast(error.message, 'error'); }
}
async function callNext() { const person = state.nextCandidate; if (person) await callPatient({ hn: person.hn, vn: person.vn, patientName: person.patientName, displayName: `${person.patientName.split(' ')[0]} ${person.patientName.split(' ').slice(-1)[0].slice(0,3)}xxx`, channel: state.user.channel }); }
async function loadSettings() {
  try { const data = await request('/api/settings'); state.settings = data; const form = $('#settingsForm'); form.elements.workstation.value = data.workstation.pcname || ''; form.elements.channel.value = data.workstation.chanel || state.user.channel || ''; form.elements.displayscreen.checked = data.workstation.displayscreen === '1'; const select = form.elements.printServer; select.innerHTML = '<option value="">เลือกเครื่องพิมพ์</option>' + data.printServers.map((r) => `<option value="${escapeHtml(r.server_name)}">${escapeHtml(r.server_name)}</option>`).join(''); select.value = data.workstation.print_server || ''; }
  catch (error) { $('#settingsMessage').textContent = error.message; }
}
async function checkHealth() {
  try {
    const health = await request('/api/health');
    if (health.demo) { $('#connectionText').textContent = 'โหมดสาธิต · ไม่ใช้ฐานข้อมูลจริง'; $('.connection-dot').classList.remove('offline'); return; }
    const ok = health.hosxp === 'connected' && health.applicationDb === 'connected';
    const appStatus = health.applicationDb === 'connected' ? 'ฐานข้อมูลแอปพร้อม' : health.applicationDb === 'not-configured' ? 'ยังไม่ตั้งค่าฐานข้อมูลแอป' : 'ฐานข้อมูลแอปเชื่อมต่อไม่ได้';
    $('#connectionText').textContent = ok ? 'เชื่อมต่อ HOSxP และฐานข้อมูลแอปแล้ว' : health.hosxp !== 'connected' ? 'HOSxP เชื่อมต่อไม่ได้' : appStatus;
    $('.connection-dot').classList.toggle('offline', !ok);
  }
  catch { $('#connectionText').textContent = 'ตรวจสอบการเชื่อมต่อไม่ได้'; $('.connection-dot').classList.add('offline'); }
}

$('#loginForm').addEventListener('submit', async (event) => {
  event.preventDefault(); const form = event.currentTarget; const button = form.querySelector('button[type=submit]'); button.disabled = true; $('#loginError').textContent = '';
  try { const result = await request('/api/auth/login', { method: 'POST', body: JSON.stringify(formData(form)) }); form.reset(); showApp(result.user); }
  catch (error) { $('#loginError').textContent = error.message; }
  finally { button.disabled = false; }
});
$('#logoutBtn').addEventListener('click', async () => { await request('/api/auth/logout', { method: 'POST' }); showLogin(); });
$('#nav').addEventListener('click', (event) => { const link = event.target.closest('[data-page]'); if (link) { event.preventDefault(); location.hash = link.dataset.page; setPage(link.dataset.page); } });
window.addEventListener('hashchange', () => setPage(location.hash.slice(1)));
document.addEventListener('click', (event) => {
  const go = event.target.closest('[data-go]'); if (go) { location.hash = go.dataset.go; setPage(go.dataset.go); }
  const patient = event.target.closest('[data-hn]'); if (patient && !patient.hasAttribute('data-prescription')) openPatient(patient.dataset.hn);
  const close = event.target.closest('[data-close-modal]'); if (close) closeModal();
  const rx = event.target.closest('[data-prescription]'); if (rx) loadPrescription(rx.dataset.hn, rx.dataset.prescription, rx);
  const editUsage = event.target.closest('[data-edit-usage]'); if (editUsage) { const editor = editUsage.nextElementSibling; editor.classList.toggle('hidden'); editor.querySelector('input').focus(); }
  const usageOption = event.target.closest('[data-usage-code]'); if (usageOption) { const editor = usageOption.closest('.usage-editor'); const input = editor.querySelector('[data-usage-search]'); input.value = usageOption.dataset.usageLabel; input.dataset.selectedCode = usageOption.dataset.usageCode; editor.querySelector('.save-usage').disabled = false; editor.querySelector('.usage-options').replaceChildren(); }
  const saveUsage = event.target.closest('.save-usage'); if (saveUsage) saveDrugUsage(saveUsage);
  if (event.target.closest('[data-close-rx]')) $('#prescriptionPanel')?.classList.add('hidden');
  if (event.target.closest('[data-action="refresh-opd"]')) loadOpd(); if (event.target.closest('[data-action="refresh-ipd"]')) loadIpd();
});
document.addEventListener('input', (event) => {
  const input = event.target.closest('[data-usage-search]'); if (!input) return;
  const editor = input.closest('.usage-editor'); const options = editor.querySelector('.usage-options'); const save = editor.querySelector('.save-usage');
  input.dataset.selectedCode = ''; save.disabled = true; clearTimeout(usageSearchTimer);
  if (input.value.trim().length < 1) { options.replaceChildren(); return; }
  usageSearchTimer = setTimeout(async () => {
    try {
      const rows = await request(`/api/drug-usage?q=${encodeURIComponent(input.value.trim())}`);
      options.innerHTML = rows.map((row) => `<button type="button" class="usage-option" data-usage-code="${escapeHtml(row.drugusage)}" data-usage-label="${escapeHtml(`${row.shortlist || ''} · ${row.usageName || ''}`)}"><b>${escapeHtml(row.shortlist || row.drugusage)}</b><span>${escapeHtml(row.usageName || '')}</span></button>`).join('') || '<div class="quiet-empty">ไม่พบวิธีใช้</div>';
    } catch (error) { options.innerHTML = `<div class="quiet-empty">${escapeHtml(error.message)}</div>`; }
  }, 220);
});
document.addEventListener('input', (event) => {
  const input = event.target.closest('#medErrorForm input[name="drug1"], #medErrorForm input[name="drug2"]'); if (!input) return;
  clearTimeout(drugSearchTimer); const list = $('#medDrugSuggestions');
  if (input.value.trim().length < 2) { list.replaceChildren(); return; }
  drugSearchTimer = setTimeout(async () => {
    try { const rows = await request(`/api/drugs?q=${encodeURIComponent(input.value.trim())}`); list.innerHTML = rows.map((r) => `<option value="${escapeHtml(`${r.name} ${r.strength || ''} · ${r.icode}`.trim())}"></option>`).join(''); }
    catch { list.replaceChildren(); }
  }, 220);
});
async function saveDrugUsage(button) {
  const editor = button.closest('.usage-editor'); const code = editor.querySelector('[data-usage-search]').dataset.selectedCode;
  if (!code) return;
  button.disabled = true;
  try { await request('/api/prescriptions/usage', { method: 'PUT', body: JSON.stringify({ hosGuid: button.dataset.guid, drugusage: code, spUse: '' }) }); toast('บันทึกวิธีใช้ยาแล้ว'); const panel = $('#prescriptionPanel'); await loadPrescription(panel.dataset.hn, panel.dataset.vn, null); }
  catch (error) { button.disabled = false; toast(error.message, 'error'); }
}
$('#quickSearchForm').addEventListener('submit', (event) => { event.preventDefault(); searchPatients(event.currentTarget.elements.q.value, $('#quickResults')); });
$('#patientSearchForm').addEventListener('submit', (event) => { event.preventDefault(); searchPatients(event.currentTarget.elements.q.value, $('#patientResults')); });
$('#opdFilter').addEventListener('input', renderOpd);
$('#callNextBtn').addEventListener('click', callNext);
$('#refreshBtn').addEventListener('click', () => { if (state.page === 'dashboard') loadDashboard(); else if (state.page === 'opd') loadOpd(); else if (state.page === 'ipd') loadIpd(); });
$('#medErrorForm').addEventListener('submit', async (event) => { event.preventDefault(); const form = event.currentTarget; const data = formData(form); const button = form.querySelector('button[type=submit]'); button.disabled = true; $('#medErrorMessage').textContent = '';
  try { await request('/api/med-errors', { method: 'POST', body: JSON.stringify({ date: data.date, department: data.department, event: data.event, eventDetail: data.detail, drug1: data.drug1, drug2: data.drug2, level: data.level, solution: data.solution }) }); form.reset(); form.elements.date.value = localDateInput(); $('#medErrorMessage').textContent = 'บันทึกเหตุการณ์เรียบร้อย'; toast('บันทึก Med Error แล้ว'); }
  catch (error) { $('#medErrorMessage').textContent = error.message; $('#medErrorMessage').classList.add('error-text'); }
  finally { button.disabled = false; }
});
$('#medEventType').addEventListener('change', (event) => {
  const options = medErrorDetails[event.target.value] || [];
  $('#medEventDetail').innerHTML = '<option value="">เลือกรายละเอียด</option>' + options.map(([code, description]) => `<option value="${code}">${code} · ${escapeHtml(description)}</option>`).join('');
});
$('#settingsForm').addEventListener('submit', async (event) => { event.preventDefault(); const form = event.currentTarget; const button = form.querySelector('button[type=submit]'); button.disabled = true;
  try { await request('/api/settings', { method: 'PUT', body: JSON.stringify({ channel: form.elements.channel.value, printServer: form.elements.printServer.value, displayscreen: form.elements.displayscreen.checked }) }); state.user.channel = form.elements.channel.value; $('#userWorkstation').textContent = `จุดบริการ ${state.user.channel || 'ยังไม่ระบุ'}`; $('#settingsMessage').textContent = 'บันทึกการตั้งค่าเรียบร้อย'; toast('บันทึกการตั้งค่าแล้ว'); }
  catch (error) { $('#settingsMessage').textContent = error.message; }
  finally { button.disabled = false; }
});
$('#patientModal').addEventListener('keydown', (event) => { if (event.key === 'Escape') closeModal(); });

(async function boot() {
  $('#todayText').textContent = new Intl.DateTimeFormat('th-TH', { dateStyle: 'full' }).format(new Date());
  $('#footerYear').textContent = new Date().getFullYear() + 543;
  const medDate = $('#medErrorForm').elements.date; medDate.value = localDateInput();
  try { const health = await request('/api/health'); if (health.demo) $('#loginForm .login-help').textContent = 'โหมดสาธิต: ใช้ชื่อผู้ใช้ demo และรหัสผ่าน demo · ไม่เชื่อมต่อฐานข้อมูล'; } catch { /* Login will surface connection errors when submitted. */ }
  try { const { user } = await request('/api/auth/me'); if (user) showApp(user); else showLogin(); } catch { showLogin(); }
  if (location.hash) setPage(location.hash.slice(1));
})();
