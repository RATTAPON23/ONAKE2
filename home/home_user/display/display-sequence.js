export const PLAYED_SEQUENCE_STORAGE_KEY = 'onakae_tv_played_seq';
export const ACTIVE_SPEAKER_STORAGE_KEY = 'onakae_tv_active_speaker';
export const STOP_AUDIO_MESSAGE_TYPE = 'STOP_AUDIO';
export const DISPLAY_AUDIO_LOCK_NAME = 'onakae-tv-audio-playback';

export function createDisplayTabId(cryptoObject = globalThis.crypto) {
  if (typeof cryptoObject?.randomUUID === 'function') return cryptoObject.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function getDisplayBaselineSequence(snapshot, pendingUpdates = []) {
  const serverSessionId = String(snapshot?.serverSessionId || '');
  const parsedSnapshotSeq = Number(snapshot?.announcementSeq);
  const snapshotSeq = Number.isSafeInteger(parsedSnapshotSeq) && parsedSnapshotSeq >= 0
    ? parsedSnapshotSeq
    : 0;
  const firstPendingCallSeq = pendingUpdates.reduce((firstSeq, update) => {
    const state = update?.state;
    if (String(state?.serverSessionId || '') !== serverSessionId || !state?.queueNumber) {
      return firstSeq;
    }
    const sequence = Number(state.announcementSeq);
    if (!Number.isSafeInteger(sequence) || sequence < 1) return firstSeq;
    return firstSeq === null ? sequence : Math.min(firstSeq, sequence);
  }, null);

  return firstPendingCallSeq === null
    ? snapshotSeq
    : Math.min(snapshotSeq, firstPendingCallSeq - 1);
}

export function createCrossTabSequencePlayer({ storage, locks, channel, tabId, stopAudio = () => {} }) {
  let fallbackPlaybackQueue = Promise.resolve();
  let activePlayback = null;

  function claim(sessionId, seq) {
    if (!storage) throw new Error('localStorage is unavailable for the TV audio claim');
    const value = `${sessionId}:${seq}`;
    const previous = storage.getItem(PLAYED_SEQUENCE_STORAGE_KEY) || '';
    const separator = previous.lastIndexOf(':');
    const previousSession = separator >= 0 ? previous.slice(0, separator) : '';
    const previousSeq = separator >= 0 ? Number(previous.slice(separator + 1)) : 0;
    if (previousSession === sessionId && Number.isSafeInteger(previousSeq) && previousSeq >= seq) {
      return false;
    }
    storage.setItem(PLAYED_SEQUENCE_STORAGE_KEY, value);
    return storage.getItem(PLAYED_SEQUENCE_STORAGE_KEY) === value;
  }

  async function play(sessionId, seq, state, source, announce) {
    const currentPlayback = activePlayback;
    if (currentPlayback?.sessionId === sessionId && currentPlayback.seq < seq) {
      stopAudio();
    }

    let activeSpeaker = null;
    try {
      activeSpeaker = JSON.parse(storage?.getItem(ACTIVE_SPEAKER_STORAGE_KEY) || 'null');
    } catch (error) {
      console.error('[DISPLAY-AUDIO] Could not read the active display speaker', error);
    }
    if (activeSpeaker
      && activeSpeaker.type !== STOP_AUDIO_MESSAGE_TYPE
      && activeSpeaker.tabId !== tabId
      && activeSpeaker.serverSessionId === sessionId
      && Number.isSafeInteger(Number(activeSpeaker.seq))
      && Number(activeSpeaker.seq) < seq) {
      const stopMessage = {
        type: STOP_AUDIO_MESSAGE_TYPE,
        tabId,
        targetTabId: activeSpeaker.tabId,
        serverSessionId: sessionId,
        previousSessionId: activeSpeaker.serverSessionId,
        seq,
        previousSeq: Number(activeSpeaker.seq),
      };
      try {
        if (channel?.postMessage) channel.postMessage(stopMessage);
        else storage?.setItem(ACTIVE_SPEAKER_STORAGE_KEY, JSON.stringify(stopMessage));
      } catch (error) {
        console.error('[DISPLAY-AUDIO] Could not signal the active display speaker to stop', error);
        if (channel?.postMessage) {
          try {
            storage?.setItem(ACTIVE_SPEAKER_STORAGE_KEY, JSON.stringify(stopMessage));
          } catch (fallbackError) {
            console.error('[DISPLAY-AUDIO] Could not store the display stop signal', fallbackError);
          }
        }
      }
    } else if (activeSpeaker?.tabId === tabId
      && activeSpeaker.serverSessionId === sessionId
      && Number.isSafeInteger(Number(activeSpeaker.seq))
      && Number(activeSpeaker.seq) < seq
      && currentPlayback?.sessionId !== sessionId) {
      stopAudio();
    }

    const runWithPlaybackLock = async () => {
      if (!claim(sessionId, seq)) return false;
      try {
        storage?.setItem(ACTIVE_SPEAKER_STORAGE_KEY, JSON.stringify({
          tabId,
          serverSessionId: sessionId,
          seq,
        }));
      } catch (error) {
        console.error('[DISPLAY-AUDIO] Could not store the active display speaker', error);
      }

      const playback = { sessionId, seq };
      activePlayback = playback;
      try {
        await announce(state, source);
      } finally {
        if (activePlayback === playback) activePlayback = null;
        try {
          const currentSpeaker = JSON.parse(storage?.getItem(ACTIVE_SPEAKER_STORAGE_KEY) || 'null');
          if (currentSpeaker?.tabId === tabId
            && currentSpeaker.serverSessionId === sessionId
            && Number(currentSpeaker.seq) === seq) {
            storage?.removeItem(ACTIVE_SPEAKER_STORAGE_KEY);
          }
        } catch (error) {
          console.error('[DISPLAY-AUDIO] Could not clear the active display speaker', error);
        }
      }
      return true;
    };

    if (typeof locks?.request === 'function') {
      return locks.request(DISPLAY_AUDIO_LOCK_NAME, { mode: 'exclusive' }, runWithPlaybackLock);
    }
    const playback = fallbackPlaybackQueue.then(runWithPlaybackLock, runWithPlaybackLock);
    fallbackPlaybackQueue = playback.then(() => undefined, () => undefined);
    return playback;
  }

  return Object.freeze({ play });
}

export function listenForCrossTabStop({ channel, storage, tabId, stopAudio, eventTarget = globalThis }) {
  let lastStopToken = '';
  function applyStop(message) {
    if (message?.type !== STOP_AUDIO_MESSAGE_TYPE
      || message.tabId === tabId
      || message.targetTabId !== tabId
      || message.serverSessionId !== message.previousSessionId
      || !Number.isSafeInteger(Number(message.seq))
      || !Number.isSafeInteger(Number(message.previousSeq))
      || Number(message.seq) <= Number(message.previousSeq)) return;
    const token = `${message.tabId}:${message.serverSessionId}:${message.seq}`;
    if (token === lastStopToken) return;
    lastStopToken = token;
    stopAudio();
  }

  const onMessage = event => {
    applyStop(event.data);
  };
  const onStorage = event => {
    if (event.key !== ACTIVE_SPEAKER_STORAGE_KEY || !event.newValue) return;
    try {
      const message = JSON.parse(event.newValue);
      applyStop(message);
    } catch (error) {
      console.warn('[DISPLAY-AUDIO] Ignoring invalid active-speaker storage value', error);
    }
  };

  channel?.addEventListener('message', onMessage);
  eventTarget.addEventListener('storage', onStorage);
  return () => {
    channel?.removeEventListener('message', onMessage);
    eventTarget.removeEventListener('storage', onStorage);
  };
}

export function createDisplaySequenceGate({ playSequence, announce }) {
  let activeSessionId = null;
  let lastProcessedSeq = 0;

  async function handleDisplayUpdate(state, source) {
    if (!state || typeof state !== 'object') return false;
    const serverSessionId = String(state.serverSessionId || '');
    if (!serverSessionId) return false;
    const parsedSeq = Number(state.announcementSeq);
    const seq = Number.isSafeInteger(parsedSeq) && parsedSeq >= 0 ? parsedSeq : 0;

    if (serverSessionId !== activeSessionId) {
      activeSessionId = serverSessionId;
      lastProcessedSeq = 0;
      if (source === 'Polling baseline' || !state.queueNumber) {
        lastProcessedSeq = seq;
        return false;
      }
    }
    if (seq <= lastProcessedSeq) return false;
    if (!state.queueNumber) return false;

    lastProcessedSeq = seq;
    return playSequence(
      serverSessionId,
      seq,
      state,
      source,
      (announcement, announcementSource) => announce(announcement, announcementSource),
    );
  }

  return Object.freeze({
    handleDisplayUpdate,
    getState: () => ({ activeSessionId, lastProcessedSeq }),
  });
}
