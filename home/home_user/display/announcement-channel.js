import { normalizeVoiceRate, storeVoiceRate, VOICE_RATE_STORAGE_KEY } from './voice-rate.js';
import { normalizeVoiceEnabled, storeVoiceEnabled, TV_AUDIO_STORAGE_KEY } from './voice-audio.js';

const CHANNEL_NAME = 'onakae_queue_channel';
const ANNOUNCEMENT_STORAGE_KEY = 'onakae_latest_announcement';
const ANNOUNCEMENT_MESSAGE_TYPE = 'queue-announcement';
const VOICE_RATE_MESSAGE_TYPE = 'voice-rate';
const VOICE_ENABLED_MESSAGE_TYPE = 'voice-enabled';
const VOICE_BLOCKED_MESSAGE_TYPE = 'voice-blocked';
export const VOICE_BLOCKED_MESSAGE = 'หน้าจอ TV ถูกเบราว์เซอร์บล็อกเสียง กรุณาตั้งค่าอนุญาตเสียง (Allow Sound) ที่แท็บหน้าจอ TV';
let channel = null;

try {
  if (typeof BroadcastChannel !== 'undefined') channel = new BroadcastChannel(CHANNEL_NAME);
} catch (error) {
  console.warn('เปิด BroadcastChannel สำหรับคิวไม่ได้', error);
}

function deliverMessage(message, listener, source) {
  if (message?.type !== ANNOUNCEMENT_MESSAGE_TYPE || !message.announcement?.announcementId) return;
  listener(message.announcement, source);
}

export function publishQueueAnnouncement(announcement) {
  if (!announcement?.announcementId) throw new TypeError('announcementId is required');
  const message = { type: ANNOUNCEMENT_MESSAGE_TYPE, announcement };
  try {
    channel?.postMessage(message);
  } catch (error) {
    console.warn('ส่งสัญญาณคิวผ่าน BroadcastChannel ไม่สำเร็จ', error);
  }
  try {
    localStorage.setItem(ANNOUNCEMENT_STORAGE_KEY, JSON.stringify(message));
  } catch (error) {
    console.warn('ส่งสัญญาณคิวผ่าน localStorage ไม่สำเร็จ', error);
  }
}

export function listenForQueueAnnouncements(listener) {
  const onChannelMessage = event => deliverMessage(event.data, listener, 'BroadcastChannel');
  const onStorage = event => {
    if (event.key !== ANNOUNCEMENT_STORAGE_KEY || !event.newValue) return;
    try {
      deliverMessage(JSON.parse(event.newValue), listener, 'storage');
    } catch (error) {
      console.warn('อ่านสัญญาณคิวจาก localStorage ไม่สำเร็จ', error);
    }
  };

  channel?.addEventListener('message', onChannelMessage);
  window.addEventListener('storage', onStorage);
  return () => {
    channel?.removeEventListener('message', onChannelMessage);
    window.removeEventListener('storage', onStorage);
  };
}

export function publishVoiceRate(value) {
  const voiceRate = storeVoiceRate(value);
  const message = { type: VOICE_RATE_MESSAGE_TYPE, voiceRate };
  try {
    channel?.postMessage(message);
  } catch (error) {
    console.warn('ส่งความเร็วเสียงผ่าน BroadcastChannel ไม่สำเร็จ', error);
  }
  return voiceRate;
}

export function listenForVoiceRates(listener) {
  const onChannelMessage = event => {
    if (event.data?.type === VOICE_RATE_MESSAGE_TYPE) {
      listener(normalizeVoiceRate(event.data.voiceRate));
    }
  };
  const onStorage = event => {
    if (event.key === VOICE_RATE_STORAGE_KEY && event.newValue !== null) {
      listener(normalizeVoiceRate(event.newValue));
    }
  };

  channel?.addEventListener('message', onChannelMessage);
  window.addEventListener('storage', onStorage);
  return () => {
    channel?.removeEventListener('message', onChannelMessage);
    window.removeEventListener('storage', onStorage);
  };
}

export function publishVoiceEnabled(value) {
  const voiceEnabled = storeVoiceEnabled(value);
  const message = { type: VOICE_ENABLED_MESSAGE_TYPE, voiceEnabled };
  try {
    channel?.postMessage(message);
  } catch (error) {
    console.warn('ส่งสถานะเสียงผ่าน BroadcastChannel ไม่สำเร็จ', error);
  }
  return voiceEnabled;
}

export function listenForVoiceEnabled(listener) {
  const onChannelMessage = event => {
    if (event.data?.type === VOICE_ENABLED_MESSAGE_TYPE) {
      listener(normalizeVoiceEnabled(event.data.voiceEnabled));
    }
  };
  const onStorage = event => {
    if (event.key === TV_AUDIO_STORAGE_KEY) {
      listener(normalizeVoiceEnabled(event.newValue));
    }
  };

  channel?.addEventListener('message', onChannelMessage);
  window.addEventListener('storage', onStorage);
  return () => {
    channel?.removeEventListener('message', onChannelMessage);
    window.removeEventListener('storage', onStorage);
  };
}

export function publishVoiceBlocked() {
  try {
    if (!channel) throw new Error('BroadcastChannel is unavailable');
    channel.postMessage({ type: VOICE_BLOCKED_MESSAGE_TYPE });
  } catch (error) {
    console.error('ส่งสัญญาณแจ้งเตือนเสียง TV ถูกบล็อกไม่สำเร็จ', error);
  }
}

export function listenForVoiceBlocked(listener) {
  const onChannelMessage = event => {
    if (event.data?.type === VOICE_BLOCKED_MESSAGE_TYPE) {
      listener(VOICE_BLOCKED_MESSAGE);
    }
  };
  channel?.addEventListener('message', onChannelMessage);
  return () => channel?.removeEventListener('message', onChannelMessage);
}
