export function createDashboard({
  $,
  state,
  loadOpd,
  loadIpd,
  request,
  escapeHtml,
  toast,
  queueActionLock,
  publishQueueAnnouncement,
}) {
  const busyActions = new Set();

  function queueStatusLabel(status) {
    return ({ waiting: 'รอเรียก', called: 'กำลังเรียก', hold: 'พักคิว', completed: 'เสร็จแล้ว' })[status] || 'รอเรียก';
  }

  function getQueueChannel(row) {
    return row?.channel || state.user?.channel || '';
  }

  function callPayload(row) {
    return {
      hn: row.hn,
      vn: row.vn,
      patientName: row.patientName,
      channel: state.user?.channel,
      queueNumber: row.oqueue,
    };
  }

  function renderSelection() {
    const row = state.selectedQueue;
    if (!row) {
      $('#nextCallCard').innerHTML = '<span class="empty-ring">↗</span><b>ยังไม่มีคิวให้จัดการ</b><span>เลือกรายชื่อคิวจากรายการด้านซ้าย</span>';
    } else {
      const status = row.queueStatus || 'waiting';
      const channelLabel = getQueueChannel(row) ? ` · ช่อง ${escapeHtml(getQueueChannel(row))}` : '';
      $('#nextCallCard').innerHTML = `<span class="call-avatar">${escapeHtml((row.patientName || 'คิว').slice(0, 1))}</span><b>${escapeHtml(row.oqueue || '—')} · ${escapeHtml(row.patientName || 'ผู้ป่วย')}</b><span>HN ${escapeHtml(row.hn)}${channelLabel}</span><span class="queue-status-badge ${escapeHtml(status)}">${queueStatusLabel(status)}</span>`;
    }

    $('#dashboardQueue').querySelectorAll('[data-queue-select]').forEach(button => {
      const selected = button.dataset.queueSelect === String(row?.vn || '');
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });

    const status = row?.queueStatus || 'waiting';
    const hasSelected = Boolean(row);
    const hasWaiting = state.opd.some(item => item.queueStatus === 'waiting');
    const callsLocked = queueActionLock.isLocked();
    $('#callSelectedBtn').disabled = callsLocked || busyActions.has('callSelected') || !hasSelected || status === 'completed';
    $('#callNextBtn').disabled = busyActions.has('callNext') || !hasWaiting;
    $('#recallCallBtn').disabled = status !== 'called';
    $('#holdQueueBtn').disabled = busyActions.has('hold') || status !== 'called';
    $('#completeQueueBtn').disabled = busyActions.has('completed') || status !== 'called';
  }

  function selectQueue(vn) {
    const row = state.opd.find(item => String(item.vn) === String(vn));
    if (!row) return;
    state.selectedQueue = row;
    renderSelection();
  }

  async function performAction(action, actionId) {
    if (busyActions.has(actionId)) return false;
    busyActions.add(actionId);
    renderSelection();
    try {
      await action();
      return true;
    } catch (error) {
      toast(error.message, 'error');
      return false;
    } finally {
      busyActions.delete(actionId);
      renderSelection();
    }
  }

  async function performCallAction(action, button, actionId) {
    const result = await queueActionLock.run(() => performAction(action, actionId), button);
    return result.accepted && result.value !== false;
  }

  async function callSelected() {
    const row = state.selectedQueue;
    if (!row) return false;
    const result = await request('/api/calls', { method: 'POST', body: JSON.stringify(callPayload(row)) });
    if (!result.announcement) throw new Error('เซิร์ฟเวอร์ไม่ได้ส่งสัญญาณประกาศคิว');
    if (!result.duplicate) publishQueueAnnouncement(result.announcement);
    const channel = getQueueChannel(row);
    toast(result.duplicate
      ? 'คิวนี้เพิ่งถูกเรียกแล้ว'
      : `เรียกคิว ${row.oqueue || '—'}${channel ? ` ช่อง ${channel}` : ''} แล้ว`);
    await loadDashboard();
    return true;
  }

  async function callNext() {
    const result = await request('/api/calls/next', { method: 'POST', body: JSON.stringify({}) });
    const call = result.call;
    if (!result.announcement) throw new Error('เซิร์ฟเวอร์ไม่ได้ส่งสัญญาณประกาศคิว');
    if (!result.duplicate) publishQueueAnnouncement(result.announcement);
    state.selectedQueue = state.opd.find(row => String(row.vn) === String(call.vn)) || state.selectedQueue;
    const channel = getQueueChannel(call);
    toast(result.duplicate
      ? 'คิวนี้เพิ่งถูกเรียกแล้ว'
      : `เรียกคิว ${call.queueNumber || '—'}${channel ? ` ช่อง ${channel}` : ''} แล้ว`);
    await loadDashboard();
    return true;
  }

  async function recallSelected() {
    const row = state.selectedQueue;
    if (!row) return false;
    const result = await request('/api/calls', { method: 'POST', body: JSON.stringify(callPayload(row)) });
    if (!result.announcement) throw new Error('เซิร์ฟเวอร์ไม่ได้ส่งสัญญาณประกาศคิว');
    if (!result.duplicate) publishQueueAnnouncement(result.announcement);
    const channel = getQueueChannel(row);
    toast(result.duplicate
      ? 'คิวนี้เพิ่งถูกเรียกแล้ว'
      : `เรียกซ้ำคิว ${row.oqueue || '—'}${channel ? ` ช่อง ${channel}` : ''} แล้ว`);
    void loadDashboard();
    return true;
  }

  async function updateSelectedStatus(status) {
    const row = state.selectedQueue;
    if (!row) return;
    await request('/api/queue/status', {
      method: 'PATCH',
      body: JSON.stringify({ hn: row.hn, vn: row.vn, status, channel: state.user?.channel }),
    });
    toast(status === 'hold' ? `พักคิว ${row.oqueue || '—'}` : `เสร็จสิ้นคิว ${row.oqueue || '—'}`);
    await loadDashboard();
  }

  $('#callSelectedBtn').addEventListener('click', event => { void performCallAction(callSelected, event.currentTarget, 'callSelected'); });
  $('#callNextBtn').addEventListener('click', () => { void performAction(callNext, 'callNext'); });
  $('#recallCallBtn').addEventListener('click', () => { void performAction(recallSelected, 'recallSelected'); });
  $('#holdQueueBtn').addEventListener('click', () => { void performAction(() => updateSelectedStatus('hold'), 'hold'); });
  $('#completeQueueBtn').addEventListener('click', () => { void performAction(() => updateSelectedStatus('completed'), 'completed'); });

  async function loadDashboard() {
    try {
      const previousVn = state.selectedQueue?.vn;
      await Promise.all([loadOpd(), loadIpd()]);
      state.currentCall = await request('/api/calls/next');
      $('#statOpd').textContent = state.opd.length;
      $('#statCompleted').textContent = state.opd.filter(row => row.queueStatus === 'completed').length;
      state.selectedQueue = state.opd.find(row => String(row.vn) === String(previousVn))
        || state.opd.find(row => state.currentCall && String(row.vn) === String(state.currentCall.vn))
        || state.opd.find(row => row.queueStatus === 'waiting')
        || state.opd.find(row => row.queueStatus === 'hold')
        || null;
      renderSelection();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  return { loadDashboard, selectQueue, refreshSelection: renderSelection };
}
