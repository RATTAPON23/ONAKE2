import test from 'node:test';
import assert from 'node:assert/strict';
import { createQrScanner } from '../frontend/qr-scanner.js';

function createCanvas() {
  return {
    getContext() {
      return {
        drawImage() {},
        getImageData() {
          return { data: new Uint8ClampedArray(4) };
        },
      };
    },
  };
}

function createZxingBrowser(decode = () => {
  throw Object.assign(new Error('No barcode'), { name: 'NotFoundException' });
}, onFormats = () => {}) {
  return {
    BarcodeFormat: { CODE_39: 2, CODE_128: 4, QR_CODE: 11 },
    BrowserMultiFormatReader: class {
      set possibleFormats(formats) {
        this.formats = formats;
        onFormats(formats);
      }

      decodeFromCanvas(canvas) {
        return decode(canvas, this.formats);
      }
    },
  };
}

test('stops the camera and closes the modal before delivering a scanned HN', async () => {
  let scanFrame;
  let stoppedTracks = 0;
  const foundHns = [];
  const dialog = {
    open: true,
    close() {
      this.open = false;
    },
  };
  const video = {
    readyState: 2,
    videoWidth: 640,
    videoHeight: 480,
    srcObject: null,
    async play() {},
    pause() {},
  };
  const scanner = createQrScanner({
    dialog,
    video,
    message: { textContent: '' },
    canvas: createCanvas(),
    onScan: hn => foundHns.push(hn),
    windowRef: {
      isSecureContext: true,
      ZXingBrowser: createZxingBrowser(() => ({ getText: () => 'HN:6701234' })),
      performance: { now: () => 200 },
      requestAnimationFrame(callback) {
        scanFrame = callback;
        return 1;
      },
      cancelAnimationFrame() {},
    },
    navigatorRef: {
      mediaDevices: {
        async getUserMedia() {
          return { getTracks: () => [{ stop: () => { stoppedTracks += 1; } }] };
        },
        async enumerateDevices() {
          return [];
        },
      },
    },
  });

  assert.equal(await scanner.start(), true);
  await scanFrame();

  assert.deepEqual(foundHns, ['6701234']);
  assert.equal(stoppedTracks, 1);
  assert.equal(video.srcObject, null);
  assert.equal(dialog.open, false);
});

test('limits BarcodeDetector and ZXing to the three requested formats and requests HD focus', async () => {
  let scanFrame;
  let detectorFormats;
  let zxingFormats;
  let cameraConstraints;
  let focusConstraints;
  const foundScans = [];
  const videoTrack = {
    applyConstraints: async constraints => { focusConstraints = constraints; },
    getSettings: () => ({ deviceId: 'camera-hd' }),
    stop() {},
  };
  class MockBarcodeDetector {
    static async getSupportedFormats() {
      return ['code_39', 'code_128', 'qr_code', 'ean_13'];
    }

    constructor(options) {
      detectorFormats = options.formats;
    }

    async detect() {
      return [{ format: 'code_39', rawValue: '*660000180*' }];
    }
  }
  const scanner = createQrScanner({
    dialog: { open: true, close() { this.open = false; } },
    video: {
      readyState: 2,
      videoWidth: 1280,
      videoHeight: 720,
      srcObject: null,
      async play() {},
      pause() {},
    },
    message: { textContent: '' },
    canvas: createCanvas(),
    onScan: (hn, rawValue) => foundScans.push({ hn, rawValue }),
    windowRef: {
      isSecureContext: true,
      ZXingBrowser: createZxingBrowser(undefined, formats => { zxingFormats = formats; }),
      BarcodeDetector: MockBarcodeDetector,
      performance: { now: () => 200 },
      requestAnimationFrame(callback) {
        scanFrame = callback;
        return 1;
      },
      cancelAnimationFrame() {},
    },
    navigatorRef: {
      mediaDevices: {
        async getUserMedia(constraints) {
          cameraConstraints = constraints;
          return {
            getTracks: () => [videoTrack],
            getVideoTracks: () => [videoTrack],
          };
        },
        async enumerateDevices() { return []; },
      },
    },
  });

  assert.equal(await scanner.start(), true);
  assert.deepEqual(detectorFormats, ['code_39', 'code_128', 'qr_code']);
  assert.deepEqual(zxingFormats, [2, 4, 11]);
  assert.deepEqual(cameraConstraints.video.width, { ideal: 1280 });
  assert.deepEqual(cameraConstraints.video.height, { ideal: 720 });
  assert.deepEqual(focusConstraints, { advanced: [{ focusMode: 'continuous' }] });
  await scanFrame();
  assert.deepEqual(foundScans, [{ hn: '660000180', rawValue: '*660000180*' }]);
});

test('explains that camera access requires localhost or HTTPS outside secure contexts', async () => {
  let cameraRequested = false;
  const message = { textContent: '' };
  const scanner = createQrScanner({
    dialog: { open: false, close() {} },
    video: { srcObject: null, pause() {} },
    message,
    onScan() {},
    windowRef: { isSecureContext: false },
    navigatorRef: {
      mediaDevices: {
        async getUserMedia() {
          cameraRequested = true;
          throw new Error('Should not request camera');
        },
      },
    },
  });

  assert.equal(await scanner.start(), false);
  assert.equal(cameraRequested, false);
  assert.match(message.textContent, /localhost หรือเว็บไซต์ HTTPS/);
});

test('falls back to an enumerated webcam and can switch between cameras', async () => {
  const cameraIds = ['camera-one', 'camera-two'];
  const requestedConstraints = [];
  const stoppedCameraIds = [];
  const options = [];
  let cancelledFrames = 0;
  const cameraPicker = { hidden: true };
  const cameraSelect = {
    ownerDocument: {
      createElement() {
        return {};
      },
    },
    replaceChildren() {
      options.length = 0;
    },
    append(option) {
      options.push(option);
    },
  };
  const video = {
    readyState: 0,
    srcObject: null,
    async play() {},
    pause() {},
  };
  const scanner = createQrScanner({
    dialog: { open: true, close() { this.open = false; } },
    video,
    message: { textContent: '' },
    cameraPicker,
    cameraSelect,
    canvas: createCanvas(),
    onScan() {},
    windowRef: {
      isSecureContext: true,
      ZXingBrowser: createZxingBrowser(),
      jsQR: () => null,
      requestAnimationFrame(callback) {
        void callback;
        return 1;
      },
      cancelAnimationFrame() {
        cancelledFrames += 1;
      },
    },
    navigatorRef: {
      mediaDevices: {
        async getUserMedia(constraints) {
          requestedConstraints.push(constraints);
          if (constraints.video.facingMode) {
            throw Object.assign(new Error('environment constraint unavailable'), { name: 'OverconstrainedError' });
          }
          if (!constraints.video.facingMode && !constraints.video.deviceId) {
            throw Object.assign(new Error('Default webcam unavailable'), { name: 'NotFoundError' });
          }
          const cameraId = constraints.video.deviceId?.exact || 'default-camera';
          return {
            getTracks: () => [{ stop: () => stoppedCameraIds.push(cameraId) }],
            getVideoTracks: () => [{ getSettings: () => ({ deviceId: cameraId }) }],
          };
        },
        async enumerateDevices() {
          return cameraIds.map((deviceId, index) => ({
            kind: 'videoinput',
            deviceId,
            label: `เว็บแคม ${index + 1}`,
          }));
        },
      },
    },
  });

  assert.equal(await scanner.start(), true);
  assert.deepEqual(requestedConstraints[0].video, {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    facingMode: { ideal: 'environment' },
  });
  assert.deepEqual(requestedConstraints[1].video, { width: { ideal: 1280 }, height: { ideal: 720 } });
  assert.deepEqual(requestedConstraints[2].video, {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    deviceId: { exact: 'camera-one' },
  });
  assert.equal(cameraPicker.hidden, false);
  assert.deepEqual(options.map(option => option.textContent), ['เว็บแคม 1', 'เว็บแคม 2']);
  assert.equal(cameraSelect.value, 'camera-one');

  assert.equal(await scanner.switchCamera('camera-two'), true);
  assert.deepEqual(requestedConstraints[3].video, {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    deviceId: { exact: 'camera-two' },
  });
  assert.equal(cameraSelect.value, 'camera-two');
  assert.deepEqual(stoppedCameraIds, ['camera-one']);

  scanner.stop();
  assert.deepEqual(stoppedCameraIds, ['camera-one', 'camera-two']);
  assert.equal(cancelledFrames, 2);
});

test('includes the browser camera error name and message in its notice', async () => {
  const message = { textContent: '' };
  const scanner = createQrScanner({
    dialog: { open: true, close() {} },
    video: { srcObject: null, pause() {} },
    message,
    onScan() {},
    canvas: createCanvas(),
    windowRef: { isSecureContext: true, ZXingBrowser: createZxingBrowser(), jsQR: () => null },
    navigatorRef: {
      mediaDevices: {
        async getUserMedia(constraints) {
          if (constraints.video.facingMode) {
            throw Object.assign(new Error('No matching camera'), { name: 'OverconstrainedError' });
          }
          throw Object.assign(new Error('Camera is unavailable'), { name: 'NotFoundError' });
        },
        async enumerateDevices() {
          return [];
        },
      },
    },
  });

  assert.equal(await scanner.start(), false);
  assert.match(message.textContent, /NotFoundError: Camera is unavailable/);
});

test('explains blocked permission and a camera busy or driver error separately', async () => {
  const cases = [
    ['NotAllowedError', 'Permission was denied', /ปิดกั้นสิทธิ์กล้อง.*NotAllowedError: Permission was denied/],
    ['NotReadableError', 'Device is busy', /กำลังถูกโปรแกรมอื่นใช้งาน.*NotReadableError: Device is busy/],
  ];

  for (const [name, detail, expectedMessage] of cases) {
    const message = { textContent: '' };
    const scanner = createQrScanner({
      dialog: { open: true, close() {} },
      video: { srcObject: null, pause() {} },
      message,
      canvas: createCanvas(),
      onScan() {},
      windowRef: { isSecureContext: true, ZXingBrowser: createZxingBrowser(), jsQR: () => null },
      navigatorRef: {
        mediaDevices: {
          async getUserMedia() {
            throw Object.assign(new Error(detail), { name });
          },
          async enumerateDevices() {
            return [];
          },
        },
      },
    });

    assert.equal(await scanner.start(), false);
    assert.match(message.textContent, expectedMessage);
  }
});

test('decodes an uploaded QR image and releases its bitmap before returning the HN', async () => {
  let closedBitmap = false;
  const foundHns = [];
  const dialog = { open: true, close() { this.open = false; } };
  const scanner = createQrScanner({
    dialog,
    video: { srcObject: null, pause() {} },
    message: { textContent: '' },
    canvas: createCanvas(),
    onScan: hn => foundHns.push(hn),
    windowRef: {
      isSecureContext: true,
      ZXingBrowser: createZxingBrowser(),
      jsQR: () => ({ data: '{"hn":"6701234"}' }),
      async createImageBitmap() {
        return { width: 120, height: 120, close() { closedBitmap = true; } };
      },
      cancelAnimationFrame() {},
    },
    navigatorRef: { mediaDevices: {} },
  });

  assert.equal(await scanner.scanImage({ type: 'image/png' }), true);
  assert.deepEqual(foundHns, ['6701234']);
  assert.equal(closedBitmap, true);
  assert.equal(dialog.open, false);
});

test('tries a remembered camera before the automatic environment selection', async () => {
  const requestedConstraints = [];
  const values = new Map([['onakae.qr-camera.device-id', 'remembered-camera']]);
  const scanner = createQrScanner({
    dialog: { open: true, close() {} },
    video: { srcObject: null, async play() {}, pause() {} },
    message: { textContent: '' },
    canvas: createCanvas(),
    onScan() {},
    storage: {
      getItem: key => values.get(key),
      setItem: (key, value) => values.set(key, value),
    },
    windowRef: {
      isSecureContext: true,
      ZXingBrowser: createZxingBrowser(),
      jsQR: () => null,
      requestAnimationFrame() { return 1; },
      cancelAnimationFrame() {},
    },
    navigatorRef: {
      mediaDevices: {
        async getUserMedia(constraints) {
          requestedConstraints.push(constraints);
          return {
            getTracks() { return [{ stop() {} }]; },
            getVideoTracks() {
              return [{ getSettings: () => ({ deviceId: 'remembered-camera' }) }];
            },
          };
        },
        async enumerateDevices() { return []; },
      },
    },
  });

  assert.equal(await scanner.start(), true);
  assert.deepEqual(requestedConstraints[0].video, {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    deviceId: { exact: 'remembered-camera' },
  });
  assert.equal(values.get('onakae.qr-camera.device-id'), 'remembered-camera');
  scanner.stop();
});
