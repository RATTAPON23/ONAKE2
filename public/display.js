import { createQueueAnnouncer } from '/home/home_user/display/announcement.js';
import { listenForQueueAnnouncements, listenForVoiceEnabled, publishVoiceBlocked } from '/home/home_user/display/announcement-channel.js';
import {
  getBangkokDateKey,
  getMissedCalls,
  isCallFromBangkokDate,
  normalizeQueueCall,
  orderDisplayCalls,
  queueSignature,
  selectRecentCalls,
} from '/home/home_user/display/display-model.js';
import {
  createCrossTabSequencePlayer,
  createDisplaySequenceGate,
  createDisplayTabId,
  getDisplayBaselineSequence,
  listenForCrossTabStop,
} from '/home/home_user/display/display-sequence.js';
import { normalizeVoiceEnabled, readStoredVoiceEnabled, storeVoiceEnabled } from '/home/home_user/display/voice-audio.js';
import { DEFAULT_VOICE_RATE } from '/home/home_user/display/voice-rate.js';

const clock = document.querySelector('#displayClock');
const connectionIndicator = document.querySelector('#displayConnection');
const tabId = createDisplayTabId();
let displayedCalls = [];
let latestAnnouncement = null;
let pendingAudioUnlockAnnouncement = null;
let audioUnlockRequired = false;
let audioUnlocked = false;
let audioUnlockInProgress = false;
let currentRenderedCallKey = null;
let lastDisplayedQueueSignature = null;
let voiceEnabled = readStoredVoiceEnabled();
let listenersInitialized = false;
let displayBaselineReady = false;
let pendingDisplayUpdates = [];
let updateInProgress = false;
let displayDateKey = getBangkokDateKey();
let displayClearRevision = 0;
let pendingDisplayPlaybackCount = 0;
let activeAnnouncementCount = 0;
let displayStorage;
try {
  displayStorage = globalThis.localStorage;
} catch (error) {
  console.error('[DISPLAY-AUDIO] Could not access localStorage for cross-tab claims', error);
}
let displayAudioChannel = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    displayAudioChannel = new BroadcastChannel('onakae_tv_audio_control');
  }
} catch (error) {
  console.warn('[DISPLAY-AUDIO] BroadcastChannel unavailable for cross-tab stop signals', error);
}

const crossTabSequencePlayer = createCrossTabSequencePlayer({
  storage: displayStorage,
  locks: globalThis.navigator?.locks,
  channel: displayAudioChannel,
  tabId,
  stopAudio: () => announcer.stop(),
});

function markBrowserAudioBlocked(error) {
  console.error('[TV Voice] audio.play() was blocked by the browser', error);
  publishVoiceBlocked();
}

const announcer = createQueueAnnouncer(status => {
  if (status.unlocked === true) {
    audioUnlocked = true;
    audioUnlockRequired = false;
    removeAudioUnlockListeners();
    void replayPendingAnnouncement();
  }
  if (status.blocked) {
    audioUnlockRequired = true;
    markBrowserAudioBlocked(new Error(status.message));
  }
});
announcer.setRate(DEFAULT_VOICE_RATE);

async function announceWithTracking(...args) {
  activeAnnouncementCount += 1;
  try {
    return await announcer.announce(...args);
  } finally {
    activeAnnouncementCount -= 1;
  }
}

function removeAudioUnlockListeners() {
  document.removeEventListener('pointerdown', handleAudioUnlockGesture);
  document.removeEventListener('keydown', handleAudioUnlockGesture);
}

async function replayPendingAnnouncement() {
  const pending = pendingAudioUnlockAnnouncement;
  if (!pending || !voiceEnabled) return;
  pendingAudioUnlockAnnouncement = null;
  try {
    const played = await announceWithTracking(
      pending.queueNumber,
      pending.channel,
      `${pending.serverSessionId}:${pending.announcementSeq}`,
    );
    if (!played && audioUnlockRequired) pendingAudioUnlockAnnouncement = pending;
  } catch (error) {
    if (audioUnlockRequired) pendingAudioUnlockAnnouncement = pending;
    console.error('[DISPLAY-AUDIO] Could not replay the announcement after unlocking', error);
  }
}

async function attemptAudioUnlock() {
  if (!voiceEnabled || audioUnlocked || audioUnlockInProgress) return;
  audioUnlockInProgress = true;
  try {
    const unlocked = await announcer.unlock();
    if (unlocked) {
      audioUnlocked = true;
      audioUnlockRequired = false;
      removeAudioUnlockListeners();
      void replayPendingAnnouncement();
    } else audioUnlockRequired = true;
  } catch (error) {
    console.error('[DISPLAY-AUDIO] Could not unlock browser audio', error);
    audioUnlockRequired = true;
  } finally {
    audioUnlockInProgress = false;
  }
}

function handleAudioUnlockGesture() {
  void attemptAudioUnlock();
}

document.addEventListener('pointerdown', handleAudioUnlockGesture, { passive: true });
document.addEventListener('keydown', handleAudioUnlockGesture);
const displaySequenceGate = createDisplaySequenceGate({
  playSequence: crossTabSequencePlayer.play,
  announce: async (state, source) => {
    const seq = Number(state.announcementSeq);
    console.info('[DISPLAY-AUDIO]', {
      tabId,
      source,
      serverSessionId: state.serverSessionId,
      seq,
      queueNumber: state.queueNumber,
      channel: state.channel,
    });
    let played;
    try {
      played = await announceWithTracking(
        state.queueNumber,
        state.channel,
        `${state.serverSessionId}:${seq}`,
      );
    } catch (error) {
      if (audioUnlockRequired) pendingAudioUnlockAnnouncement = state;
      throw error;
    }
    if (!played) {
      if (audioUnlockRequired) pendingAudioUnlockAnnouncement = state;
      console.warn('[DISPLAY-AUDIO] Queue announcement did not complete', {
        source,
        serverSessionId: state.serverSessionId,
        seq,
      });
    } else {
      pendingAudioUnlockAnnouncement = null;
      audioUnlocked = true;
      audioUnlockRequired = false;
      removeAudioUnlockListeners();
    }
  },
});
console.log('[TV Voice] Audio enabled state', { enabled: voiceEnabled });

function tick() { clock.textContent = new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date()); }
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]); }
function setConnectionStatus(connected) {
  connectionIndicator.classList.toggle('is-online', connected);
  connectionIndicator.classList.toggle('is-offline', !connected);
  connectionIndicator.setAttribute('aria-label', connected ? 'เชื่อมต่อ API แล้ว' : 'ขาดการเชื่อมต่อ API');
}

function callKey(call) {
  return String(call.announcementId || call.announcement_id || [
    call.lastCalledAt || call.updatedAt, call.callRevision || call.recallCount, call.calltime,
    call.queueNumber || call.queue_no || call.code || call.queue,
    call.channel || call.counterNumber || call.counter || call.chanel || call.call_chanel || call.servicePoint || call.service_point,
  ].map(value => String(value ?? '')).join('|'));
}

async function handleDisplayUpdate(state, source) {
  if (!displayBaselineReady && source !== 'Polling baseline') {
    pendingDisplayUpdates.push({ state, source });
    return false;
  }
  pendingDisplayPlaybackCount += 1;
  try {
    return await displaySequenceGate.handleDisplayUpdate(state, source);
  } catch (error) {
    console.error('[DISPLAY-AUDIO] Could not process display update', { source, error });
    return false;
  } finally {
    pendingDisplayPlaybackCount -= 1;
  }
}

function clearDisplayState() {
  latestAnnouncement = null;
  displayedCalls = [];
  pendingAudioUnlockAnnouncement = null;
  currentRenderedCallKey = null;
  lastDisplayedQueueSignature = null;
  document.querySelector('#displayCalls').innerHTML = '<div class="display-empty"><span>◷</span><b>ยังไม่มีคิวที่กำลังเรียก</b></div>';
  renderRecentCalls([]);
  renderMissedCalls([]);
}

function refreshBangkokDate() {
  const nextDateKey = getBangkokDateKey();
  if (nextDateKey === displayDateKey) return false;
  displayDateKey = nextDateKey;
  displayClearRevision += 1;
  pendingDisplayUpdates = [];
  clearDisplayState();
  return true;
}

function receiveAnnouncement(call, source = 'BroadcastChannel') {
  if (!call || typeof call !== 'object') {
    console.error('[TV Voice] Received incomplete queue announcement', call);
    return;
  }
  refreshBangkokDate();
  if (!isCallFromBangkokDate(call, displayDateKey)) return;
  const normalizedCall = normalizeQueueCall(call);
  if (!normalizedCall.queueNumber) {
    console.error('[TV Voice] Received queue announcement without a queue number', call);
    return;
  }
  const announcementId = call.announcementId || call.announcement_id;
  const announcement = {
    ...call,
    ...normalizedCall,
    ...(announcementId ? { announcementId } : {}),
  };
  console.log('[TV Voice] Queue command received', {
    announcementId: announcement.announcementId,
    queueNumber: announcement.queueNumber,
    channel: announcement.channel,
    enabled: voiceEnabled,
  });
  latestAnnouncement = announcement;
  displayedCalls = [announcement, ...displayedCalls.filter(item => callKey(item) !== callKey(announcement))].slice(0, 100);
  renderCurrentCall(announcement, true);
  renderRecentCalls(displayedCalls);
  renderMissedCalls(displayedCalls);
  void handleDisplayUpdate(announcement, source);
}

function callsWithLatestAnnouncement(calls) {
  if (!latestAnnouncement) return calls;
  const latestId = callKey(latestAnnouncement);
  if (!calls.some(call => callKey(call) === latestId)) {
    latestAnnouncement = null;
    return calls;
  }
  return [latestAnnouncement, ...calls.filter(call => callKey(call) !== latestId)];
}

function connectAnnouncementStream() {
  if (typeof EventSource === 'undefined') return;
  const stream = new EventSource('/api/display/stream');
  stream.addEventListener('display-state', event => {
    try {
      void handleDisplayUpdate(JSON.parse(event.data), 'SSE display-state');
    } catch (error) {
      console.error('อ่านสถานะลำดับประกาศจาก stream ไม่สำเร็จ', error);
    }
  });
  stream.addEventListener('queue-announcement', event => {
    try {
      receiveAnnouncement(JSON.parse(event.data), 'SSE');
    } catch (error) {
      console.error('อ่านสัญญาณประกาศคิวจาก stream ไม่สำเร็จ', error);
    }
  });
  stream.addEventListener('voice-enabled', event => {
    try {
      applyVoiceEnabled(JSON.parse(event.data).voiceEnabled);
    } catch (error) {
      console.error('อ่านสถานะเสียงจาก stream ไม่สำเร็จ', error);
    }
  });
  stream.addEventListener('display-clear', () => {
    displayClearRevision += 1;
    pendingDisplayUpdates = [];
    clearDisplayState();
  });
}

function applyVoiceEnabled(value) {
  voiceEnabled = normalizeVoiceEnabled(value);
  storeVoiceEnabled(voiceEnabled);
  announcer.setEnabled(voiceEnabled, { attemptUnlock: false });
  if (!voiceEnabled) {
    audioUnlockRequired = false;
    pendingAudioUnlockAnnouncement = null;
  }
  console.log('[TV Voice] Audio enabled state', { enabled: voiceEnabled });
}

async function loadVoiceSettings() {
  try {
    const response = await fetch('/api/display/settings', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const settings = await response.json();
    applyVoiceEnabled(settings.voiceEnabled);
  } catch (error) {
    announcer.setEnabled(voiceEnabled);
    console.error('โหลดการตั้งค่าเสียงจากระบบไม่ได้ ใช้ค่าที่บันทึกในเครื่องแทน', error);
  }
}

function renderCurrentCall(call, shouldPulse) {
  const root = document.querySelector('#displayCalls');
  if (!call) {
    lastDisplayedQueueSignature = null;
    if (currentRenderedCallKey !== null || !root.querySelector('.display-empty')) {
      root.innerHTML = '<div class="display-empty"><span>◷</span><b>ยังไม่มีคิวที่กำลังเรียก</b></div>';
    }
    currentRenderedCallKey = null;
    return;
  }
  const signature = queueSignature(call);
  const signatureChanged = signature !== lastDisplayedQueueSignature;
  if (signatureChanged) {
    lastDisplayedQueueSignature = signature;
    console.log('[TV Voice] Queue signature changed', {
      queueSignature: signature,
      queueNumber: call.queueNumber,
      channel: call.channel,
      announcementId: call.announcementId,
    });
  }
  const id = callKey(call);
  const pulse = shouldPulse && signatureChanged;
  if (id === currentRenderedCallKey && !pulse) return;
  const channelMarkup = call.channel
    ? `<div class="display-channel"><small>ช่องรับยา</small><b>${esc(call.channel)}</b></div>`
    : '';
  const callHint = call.channel ? 'โปรดรับบริการตามช่องที่แสดง' : 'โปรดฟังเสียงประกาศเรียกคิว';
  root.innerHTML = `<article id="latestDisplayCall" class="display-call featured${pulse ? ' is-pulsing' : ''}${call.channel ? '' : ' no-channel'}"><div class="display-call-main"><small>คิวที่เรียกล่าสุด</small><h2 class="display-patient-name">${esc(call.patientName || '')}</h2><div class="display-queue-number"><span>คิว</span><strong>${esc(call.queueNumber || '—')}</strong></div><span class="display-call-hint">${callHint}</span></div>${channelMarkup}</article>`;
  currentRenderedCallKey = id;
}

function renderRecentCalls(calls) {
  const section = document.querySelector('#displayRecentSection');
  const root = document.querySelector('#displayRecent');
  const recentCalls = selectRecentCalls(calls, 4);
  section.hidden = recentCalls.length === 0;
  root.innerHTML = recentCalls.map(call => `<article class="display-recent-card"><span>คิว ${esc(call.queueNumber || '—')}</span>${call.channel ? `<b>ช่องรับยา ${esc(call.channel)}</b>` : ''}</article>`).join('');
}

function renderMissedCalls(calls) {
  const banner = document.querySelector('#displayMissed');
  const missedCalls = getMissedCalls(calls);
  banner.hidden = missedCalls.length === 0;
  banner.innerHTML = missedCalls.map(call => `<span>คิว ${esc(call.queueNumber || '—')} — คิวที่เรียกแล้วไม่พบตัว กรุณาติดต่อช่องบริการ</span>`).join('');
}

async function update() {
  refreshBangkokDate();
  if (updateInProgress) return;
  updateInProgress = true;
  let requestRevision = displayClearRevision;
  try {
    const response = await fetch('/api/display', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const snapshot = await response.json();
    if (requestRevision !== displayClearRevision) return;
    const snapshotCalls = Array.isArray(snapshot?.recent)
      ? [snapshot.current, ...snapshot.recent].filter(Boolean)
      : snapshot?.calls;
    if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshotCalls)) {
      throw new Error('ข้อมูลคิวไม่ถูกต้อง');
    }
    const serverSessionId = String(snapshot.serverSessionId || '');
    const announcementSeq = Number(snapshot.announcementSeq) || 0;
    if (!serverSessionId) throw new Error('ไม่พบ serverSessionId ของหน้าจอคิว');
    const normalizedCalls = orderDisplayCalls(snapshotCalls
      .filter(call => isCallFromBangkokDate(call, displayDateKey))
      .map(normalizeQueueCall));
    setConnectionStatus(true);
    displayedCalls = callsWithLatestAnnouncement(normalizedCalls);
    renderCurrentCall(displayedCalls[0] || null, false);
    renderRecentCalls(displayedCalls);
    renderMissedCalls(displayedCalls);

    if (!displayBaselineReady) {
      const queuedUpdates = pendingDisplayUpdates;
      pendingDisplayUpdates = [];
      const baselineSequence = getDisplayBaselineSequence(
        { serverSessionId, announcementSeq },
        queuedUpdates,
      );
      await handleDisplayUpdate({ serverSessionId, announcementSeq: baselineSequence }, 'Polling baseline');
      displayBaselineReady = true;
      queuedUpdates.sort((left, right) => (
        Number(left.state?.announcementSeq || 0) - Number(right.state?.announcementSeq || 0)
      ));
      for (const queued of queuedUpdates) {
        void handleDisplayUpdate(queued.state, queued.source);
      }
    } else if (displaySequenceGate.getState().activeSessionId !== serverSessionId) {
      void handleDisplayUpdate({ serverSessionId, announcementSeq }, 'Polling baseline');
    } else {
      const lastProcessedSeq = displaySequenceGate.getState().lastProcessedSeq;
      const nextCall = normalizedCalls
        .filter(call => call.serverSessionId === serverSessionId
          && Number(call.announcementSeq) > lastProcessedSeq)
        .sort((left, right) => Number(right.announcementSeq) - Number(left.announcementSeq))[0];
      if (nextCall) {
        void handleDisplayUpdate(nextCall, 'Polling');
      }
    }
  } catch (error) {
    if (requestRevision !== displayClearRevision) return;
    document.querySelector('#displayCalls').innerHTML = '<div class="display-empty"><span>⌁</span><b>กำลังเชื่อมต่อระบบ</b><small>ไม่สามารถโหลดข้อมูลคิวได้</small></div>';
    currentRenderedCallKey = null;
    renderRecentCalls([]);
    renderMissedCalls([]);
    setConnectionStatus(false);
    console.error('ตรวจสอบข้อมูลคิวไม่ได้', error);
  } finally {
    updateInProgress = false;
  }
}
function initializeDisplay() {
  if (listenersInitialized) return;
  listenersInitialized = true;
  clearDisplayState();
  listenForCrossTabStop({
    channel: displayAudioChannel,
    storage: displayStorage,
    tabId,
    stopAudio: () => announcer.stop(),
  });
  connectAnnouncementStream();
  listenForQueueAnnouncements(receiveAnnouncement);
  listenForVoiceEnabled(applyVoiceEnabled);
  tick();
  setInterval(tick, 15000);
  loadVoiceSettings();
  update();
  setInterval(update, 1000);
  scheduleDisplayReload();
}

function scheduleDisplayReload() {
  const reloadAt = Date.now() + 4 * 60 * 60 * 1000;
  const checkReload = () => {
    const remaining = reloadAt - Date.now();
    if (remaining > 0) {
      setTimeout(checkReload, remaining);
      return;
    }
    if (activeAnnouncementCount > 0 || pendingDisplayPlaybackCount > 0) {
      setTimeout(checkReload, 15000);
      return;
    }
    window.location.reload();
  };
  setTimeout(checkReload, 4 * 60 * 60 * 1000);
}

if (!globalThis.navigator?.locks?.request) {
  console.warn('[DISPLAY-AUDIO] Web Locks API unavailable; using localStorage claim fallback');
}
if (document.readyState !== 'complete') {
  document.addEventListener('DOMContentLoaded', initializeDisplay, { once: true });
} else {
  initializeDisplay();
}
