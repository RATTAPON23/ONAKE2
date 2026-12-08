export function createQueueScreens({
  $,
  state,
  request,
  escapeHtml,
  dateText,
  timeText,
  rowButton
}) {
  function displayStatus(row) {
    const status = row.queueStatus || 'waiting';
    const labels = { waiting: 'รอเรียก', called: 'กำลังเรียก', hold: 'พักคิว', completed: 'เสร็จแล้ว' };
    const workflow = `<span class="queue-status-badge ${escapeHtml(status)}">${labels[status] || 'รอเรียก'}</span>`;
    const allergy = row.drugallergy ? '<span class="badge danger">แพ้ยา</span>' : '';
    return `${workflow}${allergy}`;
  }

  async function loadOpd() {
    const body = $('#opdRows');
    body.innerHTML = '<tr><td colspan="6" class="loading">กำลังโหลดคิว...</td></tr>';
    try {
      state.opd = await request(`/api/queue/opd?channel=${encodeURIComponent(state.user?.channel || '')}`);
      renderOpd();
    } catch (error) {
      body.innerHTML = `<tr><td colspan="6" class="empty-cell">${escapeHtml(error.message)}</td></tr>`;
    }
  }

  function renderOpd() {
    const filter = ($('#opdFilter')?.value || '').trim().toLowerCase();
    const rows = state.opd.filter((row) => (
      `${row.patientName} ${row.hn} ${row.oqueue}`.toLowerCase().includes(filter)
    ));
    $('#opdRows').innerHTML = rows.length
      ? rows.map((row) => rowButton(row)).join('')
      : '<tr><td colspan="6" class="empty-cell">ไม่พบรายการคิววันนี้</td></tr>';
    $('#opdTotal').textContent = `${rows.length} รายการ`;
    $('#opdCount').textContent = state.opd.length;
    const previewRows = state.opd.slice(0, 5);
    const visibleVisits = new Set(previewRows.map(row => String(row.vn)));
    state.opd.filter(row => row.queueStatus === 'hold' && !visibleVisits.has(String(row.vn)))
      .forEach(row => previewRows.push(row));
    $('#dashboardQueue').innerHTML = previewRows.map((row) => (
      `<button class="preview-row${state.selectedQueue?.vn === row.vn ? ' is-selected' : ''}" type="button" data-queue-select="${escapeHtml(row.vn)}" aria-pressed="${state.selectedQueue?.vn === row.vn}"><span class="queue-number">${escapeHtml(row.oqueue || '—')}</span><span class="preview-person"><b>${escapeHtml(row.patientName)}</b><small>HN ${escapeHtml(row.hn)} · ${escapeHtml(timeText(row.vsttime))}</small></span><span class="preview-row-state">${displayStatus(row)}</span><span class="preview-arrow">→</span></button>`
    )).join('') || '<div class="empty-cell">ยังไม่มีคิวผู้ป่วยนอกวันนี้</div>';
  }

  async function loadIpd() {
    const body = $('#ipdRows');
    body.innerHTML = '<tr><td colspan="6" class="loading">กำลังโหลด...</td></tr>';
    try {
      state.ipd = await request('/api/queue/ipd');
      $('#statIpd').textContent = state.ipd.length;
      body.innerHTML = state.ipd.length
        ? state.ipd.map((row) => rowButton(row, 'ipd')).join('')
        : '<tr><td colspan="6" class="empty-cell">ไม่พบผู้ป่วยในที่กำลังรักษา</td></tr>';
    } catch (error) {
      body.innerHTML = `<tr><td colspan="6" class="empty-cell">${escapeHtml(error.message)}</td></tr>`;
    }
  }

  return { loadOpd, renderOpd, loadIpd };
}
