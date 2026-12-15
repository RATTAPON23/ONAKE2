import { normalizeVoiceEnabled, readStoredVoiceEnabled } from './voice-audio.js';

const AUDIO_ROOT = '/audio/';
const SPEECH_PLAYBACK_RATE = 1.1;
const TTS_WORD_SEPARATOR = ' , ';
const CHIME_GAP_MS = 180;
const CHIME_DURATION_MS = 1320;
const CHIME_ATTACK_SECONDS = 0.012;
const AUDIO_CONTEXT_RESUME_TIMEOUT_MS = 1200;
const CLIP_GAP_MS = 350;
const ANNOUNCEMENT_COOLDOWN_MS = 4000;
const ANNOUNCEMENT_ID_DEDUPE_MS = 60_000;
const DIGIT_WORDS = Object.freeze(['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']);
const QUEUE_SPOKEN_CHARACTERS = Object.freeze({
  '0': DIGIT_WORDS[0],
  '1': DIGIT_WORDS[1],
  '2': DIGIT_WORDS[2],
  '3': DIGIT_WORDS[3],
  '4': DIGIT_WORDS[4],
  '5': DIGIT_WORDS[5],
  '6': DIGIT_WORDS[6],
  '7': DIGIT_WORDS[7],
  '8': DIGIT_WORDS[8],
  '9': DIGIT_WORDS[9],
  A: 'เอ',
  B: 'บี',
  C: 'ซี',
  D: 'ดี',
  E: 'อี',
  F: 'เอฟ',
  G: 'จี',
  H: 'เอช',
  I: 'ไอ',
  J: 'เจ',
  K: 'เค',
  L: 'แอล',
  M: 'เอ็ม',
  N: 'เอ็น',
  O: 'โอ',
  P: 'พี',
  Q: 'คิว',
  R: 'อาร์',
  S: 'เอส',
  T: 'ที',
  U: 'ยู',
  V: 'วี',
  W: 'ดับเบิลยู',
  X: 'เอ็กซ์',
  Y: 'วาย',
  Z: 'แซด',
  ก: 'กอไก่',
  ข: 'ขอไข่',
  ฃ: 'ขอขวด',
  ค: 'คอควาย',
  ฅ: 'คอคน',
  ฆ: 'คอระฆัง',
  ง: 'งองู',
  จ: 'จอจาน',
  ฉ: 'ฉอฉิ่ง',
  ช: 'ชอช้าง',
  ซ: 'ซอโซ่',
  ฌ: 'ฌอเฌอ',
  ญ: 'ญอหญิง',
  ฎ: 'ฎอชฎา',
  ฏ: 'ฏอปฏัก',
  ฐ: 'ฐอฐาน',
  ฑ: 'ฑอมณโฑ',
  ฒ: 'ฒอผู้เฒ่า',
  ณ: 'ณอเณร',
  ด: 'ดอเด็ก',
  ต: 'ตอเต่า',
  ถ: 'ถอถุง',
  ท: 'ทอทหาร',
  ธ: 'ธอธง',
  น: 'นอหนู',
  บ: 'บอใบไม้',
  ป: 'ปอปลา',
  ผ: 'ผอผึ้ง',
  ฝ: 'ฝอฝา',
  พ: 'พอพาน',
  ฟ: 'ฟอฟัน',
  ภ: 'ภอสำเภา',
  ม: 'มอม้า',
  ย: 'ยอยักษ์',
  ร: 'รอเรือ',
  ล: 'ลอลิง',
  ว: 'วอแหวน',
  ศ: 'ศอศาลา',
  ษ: 'ษอฤๅษี',
  ส: 'สอเสือ',
  ห: 'หอหีบ',
  ฬ: 'ฬอจุฬา',
  อ: 'อออ่าง',
  ฮ: 'ฮอนกฮูก',
});
let audioContext = null;
let audioContextConstructor = null;
let activeAudio = null;
let activeAudioCancel = null;
let activeDelayCancel = null;
let playbackGeneration = 0;
const activeOscillators = new Set();
const activeChimeGainNodes = new Map();
const recentAnnouncementCache = new Map();
const recentAnnouncementIds = new Map();

export function extractChannelDigits(value) {
  const text = String(value ?? '').trim();
  if (/^[0-9]{1,2}$/.test(text)) return text;
  const inParentheses = text.match(/\(([0-9]{1,2})\)/);
  if (inParentheses) return inParentheses[1];
  const numbers = text.match(/[0-9]+/g) || [];
  const lastNumber = numbers[numbers.length - 1] || '';
  return /^[0-9]{1,2}$/.test(lastNumber) ? lastNumber : '';
}

function validChannelDigits(value) {
  const channelDigits = extractChannelDigits(value);
  return /^[1-9][0-9]?$/.test(channelDigits) ? channelDigits : '';
}

function normalizeQueueNumber(value) {
  return String(value ?? '').trim().toUpperCase().replace(/[\s-]+/g, '');
}

function reserveRecentAnnouncement(queueNumber, channel, announcementId = '') {
  const queue = normalizeQueueNumber(queueNumber);
  const channelDigits = extractChannelDigits(channel);
  if (!queue) return true;

  const now = Date.now();
  for (const [key, announcement] of recentAnnouncementCache) {
    if (now - announcement.timestamp >= ANNOUNCEMENT_COOLDOWN_MS) recentAnnouncementCache.delete(key);
  }
  for (const [id, timestamp] of recentAnnouncementIds) {
    if (now - timestamp >= ANNOUNCEMENT_ID_DEDUPE_MS) recentAnnouncementIds.delete(id);
  }
  const id = String(announcementId ?? '');
  if (id && recentAnnouncementIds.has(id)) return false;
  const key = `${queue}|${channelDigits || '-'}`;
  const previous = recentAnnouncementCache.get(key);
  if (previous && now - previous.timestamp < ANNOUNCEMENT_COOLDOWN_MS) {
    if (!id || id === previous.announcementId) return false;
  }
  recentAnnouncementCache.set(key, { timestamp: now, announcementId: id });
  if (id) {
    recentAnnouncementIds.set(id, now);
    if (recentAnnouncementIds.size > 512) {
      recentAnnouncementIds.delete(recentAnnouncementIds.keys().next().value);
    }
  }
  return true;
}

function releaseRecentAnnouncement(queueNumber, channel, announcementId = '') {
  const queue = normalizeQueueNumber(queueNumber);
  const channelDigits = extractChannelDigits(channel);
  const id = String(announcementId ?? '');
  if (id) recentAnnouncementIds.delete(id);
  if (!queue) return;
  const key = `${queue}|${channelDigits || '-'}`;
  if (recentAnnouncementCache.get(key)?.announcementId === id) {
    recentAnnouncementCache.delete(key);
  }
}

function queueSpeech(queueNumber) {
  const queue = normalizeQueueNumber(queueNumber);
  if (!queue || Array.from(queue).length > 12) throw new Error('หมายเลขคิวไม่ถูกต้อง');
  const words = Array.from(queue, character => QUEUE_SPOKEN_CHARACTERS[character]);
  if (words.some(word => !word)) throw new Error('หมายเลขคิวต้องมีเฉพาะตัวเลขหรือตัวอักษรที่รองรับ');
  return words;
}

export function buildQueueAnnouncementText(queueNumber, channel) {
  const channelDigits = validChannelDigits(channel);
  const queueWords = queueSpeech(queueNumber).join(' ');
  return channelDigits
    ? `ขอเชิญหมายเลข ${queueWords} ที่ช่องรับยา ${channelDigits} ค่ะ`
    : `ขอเชิญหมายเลข ${queueWords} ค่ะ`;
}

export function buildSpeechSegments(queueNumber, channel) {
  const channelDigits = validChannelDigits(channel);
  const baseSegments = [
    'ขอเชิญหมายเลขคิว',
    queueSpeech(queueNumber).join(TTS_WORD_SEPARATOR),
  ];
  if (!channelDigits) return [...baseSegments, 'ค่ะ'];
  return [
    ...baseSegments,
    'รับยาที่',
    `ช่องจ่ายยา${TTS_WORD_SEPARATOR}${Array.from(channelDigits, digit => DIGIT_WORDS[Number(digit)]).join(TTS_WORD_SEPARATOR)}`,
    'ค่ะ',
  ];
}

export function buildOfflinePlaylist(queueNumber, channel) {
  const queue = normalizeQueueNumber(queueNumber);
  const channelDigits = validChannelDigits(channel);
  if (!/^[0-9]{1,12}$/.test(queue)) return null;
  return [
    'invite.mp3',
    ...Array.from(queue, digit => `${digit}.mp3`),
    ...(channelDigits ? ['counter.mp3', ...Array.from(channelDigits, digit => `${digit}.mp3`)] : []),
    'ending.mp3',
  ];
}

function getAudioContext() {
  const browserWindow = globalThis.window;
  const AudioContextConstructor = browserWindow?.AudioContext || browserWindow?.webkitAudioContext;
  if (!AudioContextConstructor) return null;
  if (
    !audioContext
    || audioContext.state === 'closed'
    || audioContextConstructor !== AudioContextConstructor
  ) {
    audioContext = new AudioContextConstructor();
    audioContextConstructor = AudioContextConstructor;
  }
  return audioContext;
}

function resumeAudioContext(context) {
  if (context.state === 'running') return Promise.resolve(true);
  let timeout = null;
  try {
    const resume = context.resume();
    return Promise.race([
      Promise.resolve(resume).then(() => context.state === 'running'),
      new Promise(resolve => {
        timeout = window.setTimeout(() => resolve(false), AUDIO_CONTEXT_RESUME_TIMEOUT_MS);
      }),
    ]).catch(error => {
      console.warn('[queue-audio] Could not resume AudioContext', error);
      return false;
    }).finally(() => {
      if (timeout !== null) window.clearTimeout(timeout);
    });
  } catch (error) {
    console.warn('[queue-audio] Could not resume AudioContext', error);
    return Promise.resolve(false);
  }
}

function disconnectChimeOscillator(oscillator) {
  activeOscillators.delete(oscillator);
  const gainNodes = activeChimeGainNodes.get(oscillator) || [];
  activeChimeGainNodes.delete(oscillator);
  for (const node of [...gainNodes, oscillator]) {
    try {
      node.disconnect?.();
    } catch (error) {
      if (error?.name !== 'InvalidAccessError') {
        console.warn('[queue-audio] Could not disconnect an AudioContext chime node', error);
      }
    }
  }
}

function stopActiveChime() {
  for (const oscillator of [...activeOscillators]) {
    oscillator.onended = null;
    try {
      oscillator.stop();
    } catch (error) {
      if (error?.name !== 'InvalidStateError') {
        console.warn('[queue-audio] Could not stop an AudioContext oscillator', error);
      }
    }
    disconnectChimeOscillator(oscillator);
  }
  activeOscillators.clear();
}

function wait(milliseconds, run) {
  if (!milliseconds) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer;
    const cleanup = () => {
      window.clearTimeout(timer);
      if (activeDelayCancel === cancel) activeDelayCancel = null;
    };
    const finish = error => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve();
    };
    const cancel = () => finish(new Error('ยกเลิกเสียงประกาศแล้ว'));
    timer = window.setTimeout(() => {
      finish(run.generation === playbackGeneration ? null : new Error('ยกเลิกเสียงประกาศแล้ว'));
    }, milliseconds);
    activeDelayCancel = cancel;
  });
}

async function fetchAudioAsset(filename) {
  const url = `${AUDIO_ROOT}${encodeURIComponent(filename)}`;
  if (typeof globalThis.fetch !== 'function') return { url };
  const response = await fetch(url, { cache: 'force-cache' });
  if (!response.ok) return null;
  const blob = await response.blob();
  return blob.size ? { blob } : null;
}

async function loadOfflinePlaylist(playlist) {
  const assets = await Promise.all(playlist.map(async filename => {
    try {
      return [filename, await fetchAudioAsset(filename)];
    } catch (error) {
      console.warn('[queue-audio] Could not load local audio asset', { filename, error });
      return [filename, null];
    }
  }));
  const files = new Map(assets);
  const missingVoiceClip = playlist.slice(1).find(filename => !files.get(filename));
  return { files, complete: !missingVoiceClip, missingVoiceClip };
}

function stopActiveAudio({ suspendContext = false } = {}) {
  playbackGeneration += 1;
  globalThis.speechSynthesis?.cancel?.();
  const player = activeAudio;
  const cancel = activeAudioCancel;
  const cancelDelay = activeDelayCancel;
  activeAudio = null;
  activeAudioCancel = null;
  activeDelayCancel = null;
  cancelDelay?.();
  stopActiveChime();
  if (player) {
    player.pause();
    player.currentTime = 0;
    player.onended = null;
    player.onerror = null;
    cancel?.();
  }
  if (suspendContext && audioContext?.state === 'running' && typeof audioContext.suspend === 'function') {
    Promise.resolve(audioContext.suspend()).catch(error => {
      console.warn('[queue-audio] Could not suspend AudioContext after stopping playback', error);
    });
  }
}

function getSharedAudio() {
  if (globalThis.__ONAKAE_SHARED_AUDIO__) return globalThis.__ONAKAE_SHARED_AUDIO__;
  const AudioConstructor = globalThis.Audio;
  if (typeof AudioConstructor !== 'function') throw new Error('HTMLAudioElement is unavailable');
  globalThis.__ONAKAE_SHARED_AUDIO__ = new AudioConstructor();
  return globalThis.__ONAKAE_SHARED_AUDIO__;
}

function createSilentAudioBlob() {
  const sampleRate = 8000;
  const sampleCount = 800;
  const dataSize = sampleCount;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeText = (offset, value) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);
  new Uint8Array(buffer, 44).fill(128);
  return new Blob([buffer], { type: 'audio/wav' });
}

function unlockHtmlAudio() {
  let player;
  let source;
  try {
    player = getSharedAudio();
    if (activeAudio === player && activeAudioCancel) return Promise.resolve(true);
    player.pause();
    player.currentTime = 0;
    player.muted = false;
    player.volume = 1;
    player.preload = 'auto';
    source = URL.createObjectURL(createSilentAudioBlob());
    player.src = source;
    player.load?.();
    const playback = player.play();
    return Promise.resolve(playback).then(() => true).catch(error => {
      console.warn('[queue-audio] Could not unlock HTMLAudioElement', error);
      return false;
    }).finally(() => {
      try {
        player.pause();
        player.currentTime = 0;
        player.removeAttribute?.('src');
        player.load?.();
      } catch (error) {
        console.warn('[queue-audio] Could not reset HTMLAudioElement after unlocking', error);
      }
      if (source) {
        try {
          URL.revokeObjectURL(source);
        } catch (error) {
          console.warn('[queue-audio] Could not release the silent audio source', error);
        }
      }
    });
  } catch (error) {
    console.warn('[queue-audio] Could not unlock HTMLAudioElement', error);
    player?.pause?.();
    if (source) {
      try {
        URL.revokeObjectURL(source);
      } catch (cleanupError) {
        console.warn('[queue-audio] Could not release the silent audio source', cleanupError);
      }
    }
    return Promise.resolve(false);
  }
}

function playHtmlAudio(sourceUrl, playbackRate, run, setCancel, filename = 'tts.mp3') {
  if (activeAudioCancel) stopActiveAudio();
  else playbackGeneration += 1;
  run.generation = playbackGeneration;
  const audioGeneration = run.generation;
  return new Promise((resolve, reject) => {
    const player = getSharedAudio();
    const objectUrl = typeof sourceUrl === 'string' ? '' : URL.createObjectURL(sourceUrl);
    const source = objectUrl || sourceUrl;
    player.pause();
    player.currentTime = 0;
    player.onended = null;
    player.onerror = null;
    player.src = source;
    player.preload = 'auto';
    player.volume = 0.95;
    player.muted = false;
    player.defaultPlaybackRate = playbackRate;
    player.playbackRate = playbackRate;
    player.preservesPitch = true;
    player.mozPreservesPitch = true;
    player.webkitPreservesPitch = true;
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timeout);
      player.removeEventListener('ended', onEnded);
      player.removeEventListener('error', onError);
      try {
        if (typeof player.removeAttribute === 'function') player.removeAttribute('src');
        else player.src = '';
        player.load?.();
      } catch (error) {
        console.warn('[queue-audio] Could not clear the active audio source', error);
      }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setCancel(null);
      if (activeAudio === player) {
        activeAudio = null;
        activeAudioCancel = null;
      }
    };
    const finish = error => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) {
        player.pause();
        reject(error);
      } else {
        resolve();
      }
    };
    const onEnded = () => finish(
      audioGeneration === run.generation && audioGeneration === playbackGeneration
        ? null
        : new Error('ยกเลิกเสียงประกาศแล้ว'),
    );
    const onError = () => finish(new Error(`เล่นไฟล์เสียงไม่สำเร็จ: ${filename}`));
    const cancelPlayback = () => finish(new Error('ยกเลิกเสียงประกาศแล้ว'));
    const timeout = window.setTimeout(() => finish(new Error(`เล่นไฟล์เสียงนานเกินกำหนด: ${filename}`)), 15000);
    activeAudio = player;
    activeAudioCancel = cancelPlayback;
    player.addEventListener('ended', onEnded, { once: true });
    player.addEventListener('error', onError, { once: true });
    setCancel(cancelPlayback);
    if (run.generation !== playbackGeneration) {
      finish(new Error('ยกเลิกเสียงประกาศแล้ว'));
      return;
    }
    try {
      player.load?.();
      const playback = player.play();
      playback?.catch?.(finish);
    } catch (error) {
      finish(error);
    }
  });
}

async function playAudioAsset(asset, playbackRate, run, setCancel, filename = 'tts.mp3') {
  if (run.generation !== playbackGeneration) throw new Error('ยกเลิกเสียงประกาศแล้ว');
  const source = asset?.blob || asset?.url;
  if (!source) throw new Error(`ไม่พบข้อมูลเสียง: ${filename}`);
  return playHtmlAudio(source, playbackRate, run, setCancel, filename);
}

async function playHospitalChime(run) {
  let context;
  try {
    context = getAudioContext();
  } catch (error) {
    console.warn('[queue-audio] Could not create AudioContext for the hospital chime', error);
    return false;
  }
  if (!context) {
    console.warn('[queue-audio] AudioContext is unavailable; skipping the hospital chime');
    return false;
  }
  if (context.state !== 'running' && !await resumeAudioContext(context)) return false;
  if (run.generation !== playbackGeneration) throw new Error('ยกเลิกเสียงประกาศแล้ว');
  const start = context.currentTime;
  const tones = [
    { frequency: 659.25, offset: 0, duration: 0.68, level: 0.23 },
    { frequency: 523.25, offset: 0.48, duration: 0.82, level: 0.23 },
  ];
  try {
    for (const tone of tones) {
      if (run.generation !== playbackGeneration) throw new Error('ยกเลิกเสียงประกาศแล้ว');
      for (const partial of [
        { frequency: tone.frequency, level: tone.level },
        { frequency: tone.frequency * 2, level: tone.level * 0.16 },
      ]) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const toneStart = start + tone.offset;
        const toneEnd = toneStart + tone.duration;
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(partial.frequency, toneStart);
        gain.gain.setValueAtTime(0.0001, toneStart);
        gain.gain.exponentialRampToValueAtTime(partial.level, toneStart + CHIME_ATTACK_SECONDS);
        gain.gain.exponentialRampToValueAtTime(0.0001, toneEnd);
        oscillator.connect(gain);
        gain.connect(context.destination);
        activeOscillators.add(oscillator);
        activeChimeGainNodes.set(oscillator, [gain]);
        oscillator.onended = () => disconnectChimeOscillator(oscillator);
        oscillator.start(toneStart);
        oscillator.stop(toneEnd + 0.01);
      }
    }
  } catch (error) {
    stopActiveChime();
    if (error?.message === 'ยกเลิกเสียงประกาศแล้ว') throw error;
    console.warn('[queue-audio] Could not schedule the hospital chime', error);
    return false;
  }
  await wait(CHIME_DURATION_MS, run);
  return true;
}

async function fetchTtsAudio(text, setCancel) {
  const url = `/api/display/tts?${new URLSearchParams({ text })}`;
  if (typeof globalThis.fetch !== 'function') return { url };
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 6500);
  const cancelFetch = () => controller.abort();
  setCancel(cancelFetch);
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error(`TTS HTTP ${response.status}`);
    const blob = await response.blob();
    if (!blob.size) throw new Error('TTS returned empty audio');
    return { blob };
  } finally {
    window.clearTimeout(timeout);
    setCancel(null);
  }
}

export function createQueueAnnouncer(onStatus = () => {}) {
  const queue = [];
  let enabled = readStoredVoiceEnabled();
  let busy = false;
  let activeRun = null;
  let cancelCurrent = null;
  let rate = SPEECH_PLAYBACK_RATE;

  function report(message, error = false, blocked = false, details = {}) {
    onStatus({ enabled, message, error, blocked, ...details });
  }

  function setRunCancel(run, cancel) {
    if (activeRun === run) cancelCurrent = cancel;
  }

  async function playChime(run) {
    if (run.generation !== playbackGeneration) throw new Error('ยกเลิกเสียงประกาศแล้ว');
    const played = await playHospitalChime(run);
    if (!played) report('คลิกที่หน้าจอ 1 ครั้งเพื่อเปิดเสียงประกาศ', true, true, { unlocked: false });
    if (run.generation !== playbackGeneration) throw new Error('ยกเลิกเสียงประกาศแล้ว');
    await wait(CHIME_GAP_MS, run);
  }

  async function playQueueTts(text, run) {
    report(`กำลังอ่านออกเสียง: ${text}`, false, false, { speaking: true, text });
    const audio = await fetchTtsAudio(text, cancel => setRunCancel(run, cancel));
    if (run.generation !== playbackGeneration) throw new Error('ยกเลิกเสียงประกาศแล้ว');
    await playAudioAsset(audio, rate, run, cancel => setRunCancel(run, cancel));
    return 'เสียงหญิงไทยหลัก (Google TTS)';
  }

  async function playOfflineQueue(queueNumber, channel, run) {
    const playlist = buildOfflinePlaylist(queueNumber, channel);
    if (!playlist) return false;
    const offline = await loadOfflinePlaylist(playlist);
    if (!offline.complete) {
      console.warn('[queue-audio] Offline fallback clip is missing', {
        queueNumber,
        filename: offline.missingVoiceClip,
      });
      return false;
    }

    for (let index = 0; index < playlist.length; index += 1) {
      if (run.generation !== playbackGeneration) throw new Error('ยกเลิกเสียงประกาศแล้ว');
      const filename = playlist[index];
      await playAudioAsset(
        offline.files.get(filename),
        rate,
        run,
        cancel => setRunCancel(run, cancel),
        filename,
      );
      report(`กำลังเล่นเสียงผู้หญิง: ${filename}`, false, false, { speaking: true, text: filename });
      if (index < playlist.length - 1) {
        await wait(CLIP_GAP_MS, run);
      }
    }
    return true;
  }

  async function playAnnouncement(entry, run) {
    const queueNumber = normalizeQueueNumber(entry.queueNumber);
    await playChime(run);

    const queueText = buildQueueAnnouncementText(queueNumber, entry.channel);
    const isNumericQueue = /^[0-9]{1,12}$/.test(queueNumber);
    if (isNumericQueue && await playOfflineQueue(queueNumber, entry.channel, run)) {
      return 'เสียงผู้หญิง Offline';
    }

    try {
      return await playQueueTts(queueText, run);
    } catch (error) {
      if (run.generation !== playbackGeneration) throw new Error('ยกเลิกเสียงประกาศแล้ว');
      console.warn('[queue-audio] Online TTS unavailable; trying offline queue digits', error);
      const digits = queueNumber.replace(/[^0-9]/g, '');
      if (!isNumericQueue && digits) {
        stopActiveAudio();
        run.generation = playbackGeneration;
        if (await playOfflineQueue(digits, entry.channel, run)) {
          return 'เสียงผู้หญิง Offline (TTS fallback)';
        }
      }
      throw error;
    }
  }

  function processQueue() {
    if (busy || !enabled) return;
    const entry = queue.shift();
    if (!entry) return;
    busy = true;
    stopActiveAudio();
    const run = { generation: playbackGeneration };
    activeRun = run;
    report(entry.test ? 'กำลังทดสอบเสียง' : `กำลังประกาศคิว ${entry.queueNumber}`, false, false, {
      speaking: true,
      text: entry.queueNumber,
    });
    playAnnouncement(entry, run).then(voice => {
      console.log('[queue-audio] Announcement completed', {
        queueNumber: entry.queueNumber,
        channel: entry.channel,
        voice,
        rate,
      });
      report(entry.test ? `ทดสอบเสียงสำเร็จ · ${voice}` : `ประกาศคิวสำเร็จ · ${voice}`);
      entry.resolve(true);
    }).catch(error => {
      if (!entry.test) releaseRecentAnnouncement(entry.queueNumber, entry.channel, entry.announcementId);
      if (!enabled || error?.message === 'ยกเลิกเสียงประกาศแล้ว') {
        entry.resolve(false);
        return;
      }
      console.warn('[queue-audio] Announcement playback failed', {
        queueNumber: entry.queueNumber,
        error,
      });
      report(error.message || 'เล่นเสียงประกาศไม่สำเร็จ', true, error?.name === 'NotAllowedError');
      entry.reject(error);
    }).finally(() => {
      if (activeRun !== run) return;
      if (run.generation !== playbackGeneration) {
        activeRun = null;
        busy = false;
        queue.splice(0).forEach(pendingEntry => pendingEntry.resolve(false));
        return;
      }
      activeRun = null;
      busy = false;
      processQueue();
    });
  }

  function enqueue(queueNumber, channel, test = false, announcementId = '', reserved = false) {
    if (!enabled) return Promise.resolve(false);
    if (!test && !reserved && !reserveRecentAnnouncement(queueNumber, channel, announcementId)) {
      console.log('[queue-audio] Duplicate queue announcement skipped during cooldown', {
        queueNumber: normalizeQueueNumber(queueNumber),
        channel: extractChannelDigits(channel),
      });
      return Promise.resolve(false);
    }
    const promise = new Promise((resolve, reject) => queue.push({
      queueNumber, channel, test, announcementId, resolve, reject,
    }));
    processQueue();
    return promise;
  }

  function unlock() {
    if (!enabled) return Promise.resolve(false);
    let context;
    try {
      context = getAudioContext();
    } catch (error) {
      console.warn('[queue-audio] Could not create AudioContext while unlocking audio', error);
      return Promise.resolve(false);
    }
    const contextUnlock = context ? resumeAudioContext(context) : Promise.resolve(true);
    const htmlAudioUnlock = unlockHtmlAudio();
    return Promise.all([contextUnlock, htmlAudioUnlock]).then(([contextUnlocked, htmlAudioUnlocked]) => {
      const unlocked = contextUnlocked && htmlAudioUnlocked;
      if (unlocked) report('เสียงประกาศพร้อมใช้งาน', false, false, { unlocked: true });
      else report('คลิกที่หน้าจอ 1 ครั้งเพื่อเปิดเสียงประกาศ', true, true, { unlocked: false });
      return unlocked;
    });
  }

  function enable() {
    setEnabled(true, { attemptUnlock: false });
    return test();
  }

  function setEnabled(value, { attemptUnlock = true } = {}) {
    const nextEnabled = normalizeVoiceEnabled(value);
    if (!nextEnabled) {
      disable();
      return false;
    }
    enabled = true;
    report('เปิดเสียงประกาศอยู่');
    if (attemptUnlock) {
      unlock().catch(error => {
        if (error?.name !== 'NotAllowedError') report(error.message || 'เปิดเสียงประกาศไม่สำเร็จ', true);
      });
    }
    return true;
  }

  function test(queueNumber = '001', channel = '1') {
    if (!enabled) enabled = true;
    stop();
    const requestGeneration = playbackGeneration;
    return unlock().then(isUnlocked => (
      isUnlocked && requestGeneration === playbackGeneration
        ? enqueue(queueNumber, channel, true)
        : false
    ));
  }

  function disable() {
    enabled = false;
    stop({ suspendContext: true });
    report('ปิดเสียงเรียกคิวอยู่');
  }

  function stop({ suspendContext = false } = {}) {
    stopActiveAudio({ suspendContext });
    activeRun = null;
    busy = false;
    queue.splice(0).forEach(entry => entry.resolve(false));
    cancelCurrent?.();
    cancelCurrent = null;
  }

  function announce(queueNumber, channel, announcementId = '') {
    if (!enabled) return Promise.resolve(false);
    if (!reserveRecentAnnouncement(queueNumber, channel, announcementId)) {
      console.log('[queue-audio] Duplicate queue announcement skipped during cooldown', {
        queueNumber: normalizeQueueNumber(queueNumber),
        channel: extractChannelDigits(channel),
      });
      return Promise.resolve(false);
    }
    stop();
    return enqueue(queueNumber, channel, false, announcementId, true);
  }

  function setRate() {
    rate = SPEECH_PLAYBACK_RATE;
    return rate;
  }

  return Object.freeze({ announce, disable, enable, isEnabled: () => enabled, setEnabled, setRate, stop, test, unlock, getRate: () => rate });
}
