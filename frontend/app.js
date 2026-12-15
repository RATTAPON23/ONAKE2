import { canAccessPage } from './config/roles.js';
import { escapeHtml, formData } from './lib/dom.js';
import { loadStationSettings, saveStationSettings } from '../home/home_admin/settings/settings.js';
import { initializeAdminUsers } from '../home/home_admin/manage_users/users.js';
import { createQueueScreens } from '../home/home_user/staff_panel/queue.js';
import { request as apiRequest } from './services/apiClient.js';
import { updateNavbar } from '../home/components/navbar.js';
import { createModal } from '../home/components/modal.js';
import { updateRoleNavigation } from '../home/components/sidebar.js';
import { createToast } from '../home/components/toast.js';
import { initializeLogin } from '../home/login/login.js';
import { createDashboard } from '../home/home_admin/dashboard/dashboard.js';
import { publishQueueAnnouncement } from '../home/home_user/display/announcement-channel.js';
import { createCallPatientAction } from './call-patient.js';
import { createQrScanner } from './qr-scanner.js';
import { findQueueEntriesByHn, normalizeHn } from './services/hn-lookup.js';
import { createUsbBarcodeListener } from './services/usb-barcode.js';
import { initializeVoiceRateControls } from '../home/home_user/display/voice-rate-control.js';
import { createQueueActionLock, QUEUE_CALL_COOLDOWN_MS } from './queue-action-lock.js';
import { bindPageReloadButton } from './reload-current-page.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = { user: null, settings: null, opd: [], ipd: [], selected: null, currentCall: null, page: 'dashboard' };
const staffFontSizeController = window.StaffFontSize.controller;
const staffFontSizeButtons = $$('[data-font-size-option]');
const staffSidebarController = window.StaffSidebar.controller;
const sidebarToggleButton = $('#sidebarToggleBtn');
const labels = { dashboard: 'ภาพรวม', opd: 'คิวผู้ป่วยนอก', ipd: 'ผู้ป่วยใน', search: 'ค้นหาผู้ป่วย', 'med-error': 'บันทึก Med Error', settings: 'ตั้งค่าจุดบริการ', 'admin-users': 'จัดการผู้ใช้' };
const queueCallButtonSnapshots = new Map();
const deferredCallPatientUnlocks = [];
let refreshDashboardSelection = () => {};
const queueActionLock = createQueueActionLock({
  cooldownMs: QUEUE_CALL_COOLDOWN_MS,
  onChange(locked, activeButton) {
    if (locked) {
      const buttons = new Set($$('[data-queue-call-action]'));
      if (activeButton) buttons.add(activeButton);
      for (const button of buttons) {
        if (!queueCallButtonSnapshots.has(button)) {
          queueCallButtonSnapshots.set(button, { disabled: button.disabled, innerHTML: button.innerHTML });
        }
        button.disabled = true;
      }
      if (activeButton) activeButton.textContent = 'กำลังประกาศ...';
      return;
    }

    for (const [button, snapshot] of queueCallButtonSnapshots) {
      if (button.isConnected === false) continue;
      button.innerHTML = snapshot.innerHTML;
      button.disabled = snapshot.disabled;
    }
    queueCallButtonSnapshots.clear();
    refreshDashboardSelection();
    deferredCallPatientUnlocks.splice(0).forEach(unlock => unlock());
  },
});
function synchronizeQueueCallButtons() {
  if (!queueActionLock.isLocked()) return;
  $$('[data-queue-call-action]').forEach(button => {
    if (!queueCallButtonSnapshots.has(button)) {
      queueCallButtonSnapshots.set(button, { disabled: button.disabled, innerHTML: button.innerHTML });
    }
    button.disabled = true;
  });
}
const medErrorDetails = {
  1: [['A1','สั่งยาไม่มีข้อบ่งชี้/มีข้อห้าม/ไม่ตรงกับการวินิจฉัย'],['A2','สั่งยาที่ผู้ป่วยมีประวัติแพ้ยา'],['A3','สั่งยาในขนาดมากหรือน้อยเกินไป'],['A4','ยามีปฏิกิริยาต่อกันหรือกับยาเดิม'],['A5','คำสั่งยาไม่ครบถ้วนหรือคลาดเคลื่อน'],['A6','สั่งยาซ้ำซ้อน/ซ้ำรายการ'],['A7','สั่งยาไม่ตรงกับผู้ป่วย']],
  2: [['B1','จัดยาผิดชนิด/ขนาด/ความแรง'],['B2','จัดยาผิดรูปแบบ'],['B3','จัดยาผิดปริมาณ'],['B4','จัดยาไม่ครบ/เกินรายการ/จัดยาที่ไม่ได้สั่ง'],['B5','จัดยาหมดอายุ/เสื่อมสภาพ'],['B6','พิมพ์ฉลากคลาดเคลื่อน'],['B7','ติดฉลากยาผิด/สลับยา'],['B8','ระบุชนิดหรือปริมาณยาคลาดเคลื่อน'],['B9','คัดลอกรายการยาคลาดเคลื่อน']],
  3: [['C1','จ่ายยาผิดคน'],['C2','จ่ายยาผิดชนิด/ความแรง/ขนาด'],['C3','จ่ายยาผิดรูปแบบ'],['C4','จ่ายยาผิดปริมาณ'],['C5','จ่ายยาที่ฉลากผิด/สลับยา'],['C6','จ่ายยาไม่ครบ/เกินรายการ'],['C7','ไม่ให้คำแนะนำการใช้ยาที่เหมาะสม'],['C8','จ่ายยาหมดอายุ/เสื่อมสภาพ']],
  4: [['D1','ให้ยาผู้ป่วยผิดคน'],['D2','ให้ยาไม่ครบ'],['D3','ให้ยาผิดชนิด/ขนาด/รูปแบบ'],['D4','ให้ยาผิด Route/ตำแหน่ง'],['D5','ให้ยาในอัตราเร็วไม่ถูกต้อง'],['D6','ให้ยาที่ผู้สั่งไม่ได้สั่ง'],['D7','ให้ยามากกว่าจำนวนครั้งที่สั่ง'],['D8','ให้ยาผิดเทคนิค/เตรียมยาคลาดเคลื่อน'],['D9','ให้ยาผิดเวลา'],['D10','ลงลายมือชื่อให้ยาคลาดเคลื่อน']]
};
let usageSearchTimer;
let drugSearchTimer;

function updateStaffFontSizeButtons() {
  const activeSize = staffFontSizeController.getSize();
  staffFontSizeButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.fontSizeOption === activeSize));
  });
}

staffFontSizeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (staffFontSizeController.setSize(button.dataset.fontSizeOption)) updateStaffFontSizeButtons();
  });
});
updateStaffFontSizeButtons();

function updateSidebarToggleButton() {
  const expanded = !staffSidebarController.isCollapsed();
  const label = expanded ? 'ซ่อนแถบเมนู' : 'แสดงแถบเมนู';
  sidebarToggleButton.setAttribute('aria-expanded', String(expanded));
  sidebarToggleButton.setAttribute('aria-label', label);
  sidebarToggleButton.title = label;
}

sidebarToggleButton.addEventListener('click', () => {
  staffSidebarController.toggle();
  updateSidebarToggleButton();
});
updateSidebarToggleButton();

function dateText(value) { if (!value) return '—'; const date = new Date(String(value).replace(' ', 'T')); return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium' }).format(date); }
function timeText(value) { if (!value) return '—'; return String(value).slice(0, 5); }
function localDateInput() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function request(url, options = {}) { return apiRequest(url, options, showLogin); }
const toast = createToast($('#toast'));
const patientModal = createModal({ element: $('#patientModal') });
function showLogin() { state.user = null; updateRoleNavigation(null); $('#appView').classList.add('hidden'); $('#loginView').classList.remove('hidden'); }
function showApp(user) {
  state.user = user; $('#loginView').classList.add('hidden'); $('#appView').classList.remove('hidden');
  updateRoleNavigation(user);
  $('#userName').textContent = user.demo ? 'ผู้ทดสอบ (DEMO)' : (user.name || user.loginname); $('#welcomeName').textContent = user.name || user.loginname;
  $('#userAvatar').textContent = (user.name || user.loginname || 'น').slice(0, 1); $('#userWorkstation').textContent = `${user.role === 'admin' ? 'ผู้ดูแลระบบ' : 'เจ้าหน้าที่'} · ช่อง ${user.channel || 'ยังไม่ระบุ'}`;
  $('#medErrorReporter').textContent = user.name || user.loginname; $('#todayText').textContent = new Intl.DateTimeFormat('th-TH', { dateStyle: 'full' }).format(new Date());
  $('#footerYear').textContent = new Date().getFullYear() + 543;
  setPage('dashboard');
  syncVoiceSettings();
  loadDashboard();
}
function setPage(page) {
  if (!labels[page] || !canAccessPage(state.user?.role, page)) page = 'dashboard'; state.page = page;
  $$('.page').forEach((node) => node.classList.add('hidden'));
  $(`#${page.replace('-', '-') }Page`).classList.remove('hidden');
  updateNavbar(page, labels[page]);
  if (page === 'opd') loadOpd();
  if (page === 'ipd') loadIpd();
  if (page === 'settings') loadSettings();
  if (page === 'admin-users') adminUsers.load();
}
function displayStatus(row) { return row.drugallergy ? '<span class="badge danger">แพ้ยา</span>' : '<span class="badge neutral">รอรับบริการ</span>'; }
function rowButton(row, type = 'opd') {
  const id = type === 'ipd' ? row.an : row.oqueue;
  const date = type === 'ipd' ? dateText(row.regdate) : timeText(row.vsttime);
  const side = type === 'ipd' ? `<span class="badge blue-badge">${escapeHtml(row.wardName || 'ผู้ป่วยใน')}</span>` : displayStatus(row);
  return `<tr><td><span class="queue-number">${escapeHtml(id || '—')}</span></td><td><button class="patient-link" data-hn="${escapeHtml(row.hn)}">${escapeHtml(row.patientName)}</button>${row.drugallergy ? '<span class="allergy-dot" title="มีประวัติแพ้ยา">!</span>' : ''}</td><td class="mono">${escapeHtml(row.hn)}</td><td>${escapeHtml(date)}</td><td>${side}</td><td><button class="row-action" data-hn="${escapeHtml(row.hn)}" aria-label="ดูข้อมูลผู้ป่วย">→</button></td></tr>`;
}
const queueScreens = createQueueScreens({
  $,
  state,
  request,
  escapeHtml,
  dateText,
  timeText,
  rowButton
});
const { loadOpd, renderOpd, loadIpd } = queueScreens;
const dashboard = createDashboard({
  $, state, loadOpd, loadIpd, request, escapeHtml, toast, queueActionLock, publishQueueAnnouncement,
});
refreshDashboardSelection = dashboard.refreshSelection;
const { loadDashboard } = dashboard;
const clearDisplayButton = $('#clearDisplayBtn');
clearDisplayButton.addEventListener('click', async () => {
  if (!window.confirm('ต้องการเคลียร์รายการคิวทั้งหมดบนหน้าจอ TV หรือไม่? ข้อมูลคิวต้นทางจะไม่ถูกลบ')) return;
  clearDisplayButton.disabled = true;
  try {
    await request('/api/display/clear', { method: 'POST' });
    toast('เคลียร์รายการบนหน้าจอ TV แล้ว');
  } catch (error) {
    toast(`เคลียร์หน้าจอ TV ไม่สำเร็จ: ${error.message}`, 'error');
  } finally {
    clearDisplayButton.disabled = false;
  }
});
const callPatient = createCallPatientAction({
  request,
  publishQueueAnnouncement,
  toast,
  cooldownMs: 0,
  schedule(callback, delay) {
    return globalThis.setTimeout(() => {
      if (queueActionLock.isLocked()) deferredCallPatientUnlocks.push(callback);
      else callback();
    }, delay);
  },
  onSuccess: () => {
    patientModal.close();
    loadDashboard();
  },
});
async function searchPatients(query, target) {
  const q = query.trim(); if (q.length < 2) { target.innerHTML = '<div class="quiet-empty">กรอกคำค้นหาอย่างน้อย 2 ตัวอักษร</div>'; return; }
  target.innerHTML = '<div class="loading">กำลังค้นหา...</div>';
  try { const rows = await request(`/api/patients/search?q=${encodeURIComponent(q)}`); target.innerHTML = rows.length ? rows.map((r) => `<button class="search-result" data-hn="${escapeHtml(r.hn)}"><span class="result-avatar">${escapeHtml((r.patientName || 'ผ').slice(0,1))}</span><span class="result-details"><b>${escapeHtml(r.patientName)}</b><small>HN ${escapeHtml(r.hn)}${r.oqueue ? ` · คิว ${escapeHtml(r.oqueue)}` : ''}${r.an ? ` · AN ${escapeHtml(r.an)}` : ''}</small></span>${r.drugallergy ? '<span class="badge danger">แพ้ยา</span>' : ''}<span class="preview-arrow">→</span></button>`).join('') : '<div class="quiet-empty">ไม่พบข้อมูลที่ตรงกับคำค้น</div>'; }
  catch (error) { target.innerHTML = `<div class="quiet-empty">${escapeHtml(error.message)}</div>`; }
}
function renderHnLookupResults(rows) {
  const statusLabels = { waiting: 'รอเรียก', called: 'กำลังเรียก', hold: 'พักคิว', completed: 'เสร็จแล้ว' };
  return rows.map((row) => {
    const isIpd = row.serviceType === 'ipd';
    const queueNumber = row.oqueue || row.queueNumber || row.an || '—';
    const serviceType = isIpd ? 'ผู้ป่วยใน' : 'ผู้ป่วยนอก';
    const status = isIpd ? 'กำลังรักษา' : (statusLabels[row.queueStatus] || 'รอเรียก');
    const drugType = row.drugType || row.medicationType || 'ไม่มีข้อมูล';
    return `<article class="hn-lookup-result"><div class="hn-lookup-result-main"><b>${escapeHtml(row.patientName || 'ไม่ระบุชื่อ')}</b><dl><div><dt>เลขคิว / AN</dt><dd>${escapeHtml(queueNumber)}</dd></div><div><dt>HN</dt><dd>${escapeHtml(row.hn)}</dd></div><div><dt>ประเภทบริการ</dt><dd>${serviceType}</dd></div><div><dt>ประเภทยา</dt><dd>${escapeHtml(drugType)}</dd></div><div><dt>สถานะ</dt><dd>${status}</dd></div></dl></div><button class="button secondary" type="button" data-hn="${escapeHtml(row.hn)}">เปิดข้อมูล / เรียกคิว</button></article>`;
  }).join('');
}
async function searchQueueByHn(rawHn, scannedValue = null) {
  const results = $('#hnLookupResults');
  const hn = normalizeHn(rawHn);
  $('#hnLookupClear').hidden = !String(rawHn ?? '').trim();
  if (!hn) {
    results.innerHTML = '<div class="quiet-empty">กรุณากรอก HN ให้ถูกต้อง</div>';
    return;
  }

  $('#hnLookupInput').value = hn;
  results.innerHTML = '<div class="loading">กำลังค้นหาคิว...</div>';
  try {
    const [opdRows, ipdRows] = await Promise.all([
      request('/api/queue/opd'),
      request('/api/queue/ipd'),
    ]);
    state.opd = opdRows;
    state.ipd = ipdRows;
    const matches = findQueueEntriesByHn(hn, opdRows, ipdRows);
    results.innerHTML = matches.length
      ? renderHnLookupResults(matches)
      : scannedValue === null
        ? '<div class="quiet-empty">ไม่พบข้อมูลคิวสำหรับ HN นี้</div>'
        : `<div class="quiet-empty">ไม่พบคิวสำหรับ HN: ${escapeHtml(String(scannedValue).slice(0, 40))}</div>`;
  } catch (error) {
    results.innerHTML = `<div class="quiet-empty">${escapeHtml(error.message)}</div>`;
  }
}
function handleScannedHn(hn, rawValue = hn) {
  if (qrScannerDialog.open) qrScanner.stop();
  const input = $('#hnLookupInput');
  input.value = hn;
  $('#hnLookupClear').hidden = false;
  void searchQueueByHn(hn, rawValue);
}
const qrScannerDialog = $('#qrScannerDialog');
const qrScanner = createQrScanner({
  dialog: qrScannerDialog,
  video: $('#qrScannerVideo'),
  message: $('#qrScannerMessage'),
  cameraPicker: $('#qrScannerCameraPicker'),
  cameraSelect: $('#qrScannerCameraSelect'),
  canvas: document.createElement('canvas'),
  onScan: handleScannedHn,
});
window.addEventListener('keydown', createUsbBarcodeListener({
  isEnabled: () => Boolean(state.user),
  onScan: handleScannedHn,
}));
async function openPatient(hn) {
  patientModal.open(); $('#patientDetail').innerHTML = '<div class="loading">กำลังโหลดข้อมูลผู้ป่วย...</div>';
  try {
    const data = await request(`/api/patients/${encodeURIComponent(hn)}`); state.selected = data;
    const p = data.patient; const fullName = `${p.pname || ''}${p.fname || ''} ${p.lname || ''}`.trim();
    const age = p.birthday ? Math.max(0, new Date().getFullYear() - new Date(p.birthday).getFullYear()) : null;
    const allergies = data.allergies.length ? data.allergies.map((a) => `<div class="allergy-item"><b>${escapeHtml(a.agent || 'ไม่ระบุชื่อยา')}</b><span>${escapeHtml(a.symptom || 'ไม่ระบุอาการ')}</span></div>`).join('') : '<div class="safe-allergy">ไม่พบข้อมูลประวัติแพ้ยา</div>';
    const visits = data.visits.length ? data.visits.slice(0, 8).map((v) => `<div class="timeline-item"><span class="timeline-dot"></span><div><b>${escapeHtml(dateText(v.vstdate))}</b><p>${escapeHtml(v.symptom || 'เข้ารับบริการ')}</p>${v.diagnosis ? `<small>วินิจฉัย: ${escapeHtml(v.diagnosis)}</small><br>` : ''}<small>คิว ${escapeHtml(v.oqueue || '—')} · ${escapeHtml(timeText(v.vsttime))}</small><button class="link-button inline" data-prescription="${escapeHtml(v.vn)}" data-hn="${escapeHtml(hn)}">ดูรายการยา</button></div></div>`).join('') : '<div class="quiet-empty">ยังไม่มีประวัติรับบริการ</div>';
    const appointments = data.appointments.length ? data.appointments.map((a) => `<div class="appointment-item"><span>วันที่นัด</span><b>${escapeHtml(dateText(a.nextdate))}</b><p>${escapeHtml(a.note || '')} ${a.doctorName ? `· ${escapeHtml(a.doctorName)}` : ''}</p></div>`).join('') : '<div class="muted">ไม่มีวันนัดล่วงหน้า</div>';
    $('#patientModalTitle').textContent = fullName || 'ข้อมูลผู้ป่วย';
    const todaysVisit = data.visits.find((v) => String(v.vstdate).slice(0, 10) === localDateInput());
    const queueVisit = state.opd.find(row => row.hn === p.hn) || todaysVisit || data.visits[0] || data.activeIpd;
    const dispenseVisit = todaysVisit || (data.activeIpd ? { vn: data.activeIpd.vn, vstdate: data.activeIpd.regdate, vsttime: data.activeIpd.regtime } : null);
    $('#patientDetail').innerHTML = `<div class="patient-summary"><div class="patient-avatar">${escapeHtml((p.fname || 'ผ').slice(0,1))}</div><div class="patient-primary"><span class="eyebrow green">PATIENT PROFILE</span><h3>${escapeHtml(fullName)}</h3><div class="patient-meta"><span>HN <b>${escapeHtml(p.hn)}</b></span><span>${age === null ? 'ไม่ระบุอายุ' : `${age} ปี`}</span><span>${escapeHtml(p.pttypeName || 'ไม่ระบุสิทธิ')}</span></div></div><div class="patient-actions"><button class="button secondary" id="recordDispenseBtn" ${dispenseVisit ? '' : 'disabled'}>บันทึกจ่ายยา</button><button class="button primary" id="callPatientBtn" data-queue-call-action>เรียกคิว <span>↗</span></button></div></div>${data.activeIpd ? `<div class="notice"><b>กำลังรักษาใน ${escapeHtml(data.activeIpd.wardName || 'ผู้ป่วยใน')}</b><span>AN ${escapeHtml(data.activeIpd.an)}</span></div>` : ''}<div class="detail-grid"><section class="detail-section allergy-section"><div class="detail-heading"><b>ประวัติแพ้ยา</b><span class="badge ${data.allergies.length ? 'danger' : 'success'}">${data.allergies.length ? `${data.allergies.length} รายการ` : 'ปลอดภัย'}</span></div>${allergies}</section><section class="detail-section"><div class="detail-heading"><b>ข้อมูลติดต่อ</b></div><p class="contact-line">⌖ ${escapeHtml(p.informaddr || 'ไม่ระบุที่อยู่')}</p><p class="contact-line">☎ ${escapeHtml(p.informtel || 'ไม่ระบุเบอร์โทร')}</p></section><section class="detail-section"><div class="detail-heading"><b>ประวัติรับบริการ</b><span class="muted">ล่าสุด</span></div><div class="timeline">${visits}</div></section><section class="detail-section"><div class="detail-heading"><b>นัดหมายล่วงหน้า</b></div>${appointments}</section></div><div id="prescriptionPanel" class="prescription-panel hidden"></div>`;
    synchronizeQueueCallButtons();
    $('#callPatientBtn').addEventListener('click', event => {
      void queueActionLock.run(() => callPatient({
        hn: p.hn,
        vn: queueVisit?.vn,
        patientName: fullName,
        channel: state.user?.channel,
        queueNumber: queueVisit?.oqueue,
      }, event.currentTarget), event.currentTarget);
    });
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
function loadSettings() {
  return loadStationSettings({ $, request, state });
}
const adminUsers = initializeAdminUsers({ request, toast });
const voiceControls = initializeVoiceRateControls({ request, toast });

async function syncVoiceSettings() {
  try {
    const settings = await request('/api/display/settings');
    voiceControls.setAudioEnabled(settings.voiceEnabled, { broadcast: false, persist: true, save: false });
  } catch (error) {
    console.error('โหลดการตั้งค่าเสียงประกาศจากระบบไม่ได้', error);
    toast(`โหลดการตั้งค่าเสียงประกาศไม่สำเร็จ: ${error.message}`, 'error');
  }
}

initializeLogin({ form: $('#loginForm'), request, onAuthenticated: showApp });
$('#logoutBtn').addEventListener('click', async () => { await request('/api/auth/logout', { method: 'POST' }); showLogin(); });
$('#nav').addEventListener('click', (event) => { const link = event.target.closest('[data-page]'); if (link) { event.preventDefault(); location.hash = link.dataset.page; setPage(link.dataset.page); } });
window.addEventListener('hashchange', () => setPage(location.hash.slice(1)));
document.addEventListener('click', (event) => {
  const go = event.target.closest('[data-go]'); if (go) { location.hash = go.dataset.go; setPage(go.dataset.go); }
  const queueSelection = event.target.closest('[data-queue-select]'); if (queueSelection) dashboard.selectQueue(queueSelection.dataset.queueSelect);
  const patient = event.target.closest('[data-hn]'); if (patient && !patient.hasAttribute('data-prescription')) openPatient(patient.dataset.hn);
  const close = event.target.closest('[data-close-modal]'); if (close) patientModal.close();
  const rx = event.target.closest('[data-prescription]'); if (rx) loadPrescription(rx.dataset.hn, rx.dataset.prescription, rx);
  if (event.target.closest('[data-action="refresh-users"]') && state.user?.role === 'admin') adminUsers.load();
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
$('#hnLookupForm').addEventListener('submit', (event) => {
  event.preventDefault();
  void searchQueueByHn(event.currentTarget.elements.hn.value);
});
$('#hnLookupInput').addEventListener('input', (event) => {
  $('#hnLookupClear').hidden = !event.currentTarget.value.trim();
});
$('#hnLookupClear').addEventListener('click', () => {
  $('#hnLookupInput').value = '';
  $('#hnLookupClear').hidden = true;
  $('#hnLookupResults').innerHTML = '<div class="quiet-empty">กรอก HN เพื่อค้นหาคิว</div>';
  $('#hnLookupInput').focus();
});
$('#openQrScannerBtn').addEventListener('click', () => {
  try {
    if (!qrScannerDialog.open) qrScannerDialog.showModal();
    void qrScanner.start();
  } catch (error) {
    console.error('เปิดหน้าต่างสแกน QR ไม่สำเร็จ', error);
    $('#qrScannerMessage').textContent = 'ไม่สามารถเปิดหน้าต่างสแกน QR ได้ กรุณาลองใหม่';
  }
});
$('#closeQrScannerBtn').addEventListener('click', () => qrScanner.stop());
$('#stopQrScannerBtn').addEventListener('click', () => qrScanner.stop());
$('#qrScannerCameraSelect').addEventListener('change', (event) => {
  void qrScanner.switchCamera(event.currentTarget.value);
});
$('#qrScannerImageInput').addEventListener('change', (event) => {
  const input = event.currentTarget;
  const file = input.files?.[0];
  if (!file) return;
  void qrScanner.scanImage(file).finally(() => {
    input.value = '';
  });
});
qrScannerDialog.addEventListener('close', () => qrScanner.stop({ closeDialog: false }));
qrScannerDialog.addEventListener('click', (event) => {
  if (event.target === qrScannerDialog) qrScanner.stop();
});
$('#opdFilter').addEventListener('input', renderOpd);
bindPageReloadButton($('#refreshBtn'), window.location);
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
  try { await saveStationSettings({ form, request }); state.user.channel = form.elements.channel.value; $('#userWorkstation').textContent = `จุดบริการ ${state.user.channel || 'ยังไม่ระบุ'}`; $('#settingsMessage').textContent = 'บันทึกการตั้งค่าเรียบร้อย'; toast('บันทึกการตั้งค่าแล้ว'); }
  catch (error) { $('#settingsMessage').textContent = error.message; }
  finally { button.disabled = false; }
});
$('#patientModal').addEventListener('keydown', (event) => { if (event.key === 'Escape') patientModal.close(); });

(async function boot() {
  $('#todayText').textContent = new Intl.DateTimeFormat('th-TH', { dateStyle: 'full' }).format(new Date());
  $('#footerYear').textContent = new Date().getFullYear() + 543;
  const medDate = $('#medErrorForm').elements.date; medDate.value = localDateInput();
  try { const health = await request('/api/health'); if (health.demo) $('#loginForm .login-help').textContent = 'โหมดสาธิต: ใช้ชื่อผู้ใช้ demo และรหัสผ่าน demo · ไม่เชื่อมต่อฐานข้อมูล'; } catch { /* Login will surface connection errors when submitted. */ }
  try { const { user } = await request('/api/auth/me'); if (user) showApp(user); else showLogin(); } catch { showLogin(); }
  if (location.hash) setPage(location.hash.slice(1));
})();
