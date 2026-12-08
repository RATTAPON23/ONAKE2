import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchQueueTtsAudio, isAllowedQueueTtsText } from '../services/queueTts.js';

test('allows only the fixed queue announcement phrases needed by the TV', () => {
  assert.equal(isAllowedQueueTtsText('ขอเชิญหมายเลขคิว'), true);
  assert.equal(isAllowedQueueTtsText('ดี , ศูนย์ , ศูนย์ , หนึ่ง'), true);
  assert.equal(isAllowedQueueTtsText('ช่องจ่ายยา , หนึ่ง'), true);
  assert.equal(isAllowedQueueTtsText('ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 1 ค่ะ'), true);
  assert.equal(isAllowedQueueTtsText('ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ค่ะ'), true);
  assert.equal(isAllowedQueueTtsText('ขอเชิญหมายเลข ดี ศูนย์ ที่ช่องรับยา 100 ค่ะ'), false);
  assert.equal(isAllowedQueueTtsText('ขอเชิญหมายเลข ผู้ป่วยทดสอบ ค่ะ'), false);
  assert.equal(isAllowedQueueTtsText('ช่องจ่ายยา , ศูนย์ , หนึ่ง'), false);
  assert.equal(isAllowedQueueTtsText('ผู้ป่วยทดสอบ'), false);
});

test('proxies approved Thai queue speech to Google TTS and returns MP3 bytes', async () => {
  let requestUrl = '';
  let requestOptions;
  const audio = new Uint8Array(600).buffer;
  const speechText = 'ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 1 ค่ะ';
  const result = await fetchQueueTtsAudio(speechText, async (url, options) => {
    requestUrl = String(url);
    requestOptions = options;
    return {
      ok: true,
      headers: { get: () => 'audio/mpeg' },
      arrayBuffer: async () => audio,
    };
  });

  const parsedUrl = new URL(requestUrl);
  assert.equal(parsedUrl.hostname, 'translate.google.com');
  assert.equal(parsedUrl.pathname, '/translate_tts');
  assert.equal(parsedUrl.searchParams.get('tl'), 'th');
  assert.equal(parsedUrl.searchParams.get('q'), speechText);
  assert.equal(requestOptions.headers.Referer, 'https://translate.google.com/');
  assert.equal(result.length, 600);
});

test('rejects unapproved speech before making an upstream request', async () => {
  let requested = false;
  await assert.rejects(
    fetchQueueTtsAudio('คิวของผู้ป่วยทดสอบ', async () => { requested = true; }),
    /ไม่อยู่ในรูปแบบประกาศคิวที่อนุญาต/,
  );
  assert.equal(requested, false);
});

test('rejects malformed or oversized upstream audio', async () => {
  await assert.rejects(
    fetchQueueTtsAudio('ค่ะ', async () => ({
      ok: true,
      headers: { get: () => 'text/html' },
      arrayBuffer: async () => new Uint8Array(600).buffer,
    })),
    /ชนิดไฟล์เสียงที่ไม่รองรับ/,
  );
  await assert.rejects(
    fetchQueueTtsAudio('ค่ะ', async () => ({
      ok: true,
      headers: { get: () => 'audio/mpeg' },
      arrayBuffer: async () => new Uint8Array(1024 * 1024 + 1).buffer,
    })),
    /ข้อมูลเสียงที่ไม่ถูกต้อง/,
  );
});
