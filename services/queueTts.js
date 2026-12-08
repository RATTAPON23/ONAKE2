const DIGIT_WORDS = Object.freeze(['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']);
const QUEUE_WORDS = new Set([
  ...DIGIT_WORDS,
  'เอ', 'บี', 'ซี', 'ดี', 'อี', 'เอฟ', 'จี', 'เอช', 'ไอ', 'เจ', 'เค', 'แอล', 'เอ็ม',
  'เอ็น', 'โอ', 'พี', 'คิว', 'อาร์', 'เอส', 'ที', 'ยู', 'วี', 'ดับเบิลยู', 'เอ็กซ์',
  'วาย', 'แซด',
  'กอไก่', 'ขอไข่', 'ขอขวด', 'คอควาย', 'คอคน', 'คอระฆัง', 'งองู', 'จอจาน', 'ฉอฉิ่ง',
  'ชอช้าง', 'ซอโซ่', 'ฌอเฌอ', 'ญอหญิง', 'ฎอชฎา', 'ฏอปฏัก', 'ฐอฐาน', 'ฑอมณโฑ',
  'ฒอผู้เฒ่า', 'ณอเณร', 'ดอเด็ก', 'ตอเต่า', 'ถอถุง', 'ทอทหาร', 'ธอธง', 'นอหนู',
  'บอใบไม้', 'ปอปลา', 'ผอผึ้ง', 'ฝอฝา', 'พอพาน', 'ฟอฟัน', 'ภอสำเภา', 'มอม้า',
  'ยอยักษ์', 'รอเรือ', 'ลอลิง', 'วอแหวน', 'ศอศาลา', 'ษอฤๅษี', 'สอเสือ', 'หอหีบ',
  'ฬอจุฬา', 'อออ่าง', 'ฮอนกฮูก',
]);

function isQueueWords(text) {
  const words = text.split(' , ');
  return words.length >= 1 && words.length <= 12
    && words.join(' , ') === text
    && words.every(word => QUEUE_WORDS.has(word));
}

function isCounterWords(text) {
  const prefix = 'ช่องจ่ายยา , ';
  if (!text.startsWith(prefix)) return false;
  const words = text.slice(prefix.length).split(' , ');
  if (words.length < 1 || words.length > 2 || words.join(' , ') !== text.slice(prefix.length)) return false;
  if (words.some(word => !DIGIT_WORDS.includes(word))) return false;
  const digitText = words.map(word => DIGIT_WORDS.indexOf(word)).join('');
  const digits = Number(digitText);
  return String(digits) === digitText && digits >= 1 && digits <= 99;
}

export function isAllowedQueueTtsText(text) {
  if (typeof text !== 'string' || text.length > 240) return false;
  if (['ขอเชิญหมายเลขคิว', 'รับยาที่', 'ค่ะ'].includes(text)) return true;
  const phrasePrefix = 'ขอเชิญหมายเลข ';
  const phraseSuffix = ' ค่ะ';
  if (text.startsWith(phrasePrefix) && text.endsWith(phraseSuffix)) {
    const announcement = text.slice(phrasePrefix.length, -phraseSuffix.length);
    const channelPhrase = ' ที่ช่องรับยา ';
    const channelIndex = announcement.lastIndexOf(channelPhrase);
    if (channelIndex > 0) {
      const queueWords = announcement.slice(0, channelIndex).split(' ');
      const channelNumber = announcement.slice(channelIndex + channelPhrase.length);
      if (queueWords.length <= 12
        && queueWords.join(' ') === announcement.slice(0, channelIndex)
        && queueWords.every(word => QUEUE_WORDS.has(word))
        && /^[1-9][0-9]?$/.test(channelNumber)) {
        return true;
      }
    } else {
      const queueWords = announcement.split(' ');
      if (queueWords.length <= 12
        && queueWords.join(' ') === announcement
        && queueWords.every(word => QUEUE_WORDS.has(word))) {
        return true;
      }
    }
  }
  return isQueueWords(text) || isCounterWords(text);
}

export async function fetchQueueTtsAudio(text, fetchImpl = globalThis.fetch) {
  if (!isAllowedQueueTtsText(text)) {
    throw Object.assign(new TypeError('ข้อความ TTS ไม่อยู่ในรูปแบบประกาศคิวที่อนุญาต'), { status: 400 });
  }
  if (typeof fetchImpl !== 'function') {
    throw Object.assign(new Error('ไม่สามารถเชื่อมต่อบริการ TTS ได้'), { status: 503 });
  }

  const query = new URLSearchParams({ ie: 'UTF-8', client: 'tw-ob', tl: 'th', q: text });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetchImpl(`https://translate.google.com/translate_tts?${query}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
        Referer: 'https://translate.google.com/',
        Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw Object.assign(new Error(`Google TTS HTTP ${response.status}`), { status: 503 });
    }
    const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim();
    if (contentType !== 'audio/mpeg') {
      throw Object.assign(new Error('บริการ TTS ส่งชนิดไฟล์เสียงที่ไม่รองรับ'), { status: 502 });
    }
    const audio = Buffer.from(await response.arrayBuffer());
    if (audio.length < 501 || audio.length > 1024 * 1024) {
      throw Object.assign(new Error('บริการ TTS ส่งข้อมูลเสียงที่ไม่ถูกต้อง'), { status: 502 });
    }
    return audio;
  } catch (error) {
    if (error.status) throw error;
    throw Object.assign(new Error('บริการ TTS ออนไลน์ไม่พร้อมใช้งาน'), { status: 503, cause: error });
  } finally {
    clearTimeout(timeout);
  }
}
