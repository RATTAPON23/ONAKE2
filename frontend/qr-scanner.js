import { extractHnFromScan } from './services/hn-lookup.js';

const CAMERA_STORAGE_KEY = 'onakae.qr-camera.device-id';
const CAMERA_ERROR_NAMES = new Set(['NotAllowedError', 'PermissionDeniedError']);
const BARCODE_FORMATS = ['code_39', 'code_128', 'qr_code'];
const CAMERA_RESOLUTION = { width: { ideal: 1280 }, height: { ideal: 720 } };

function isPermissionError(error) {
  return CAMERA_ERROR_NAMES.has(error?.name);
}

function cameraErrorText(error) {
  const name = error?.name || 'UnknownError';
  const detail = error?.message ? ` ${name}: ${error.message}` : ` ${name}`;
  if (isPermissionError(error)) {
    return `เบราว์เซอร์ปิดกั้นสิทธิ์กล้อง กรุณาอนุญาตกล้องจากไอคอนด้านซ้ายของแถบที่อยู่${detail}`;
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return `ไม่พบอุปกรณ์กล้องบนเครื่องนี้ กรุณาตรวจสาย USB หรืออุปกรณ์ใน Device Manager${detail}`;
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return `กล้องอาจกำลังถูกโปรแกรมอื่นใช้งาน หรือไดรเวอร์กล้องขัดข้อง${detail}`;
  }
  return `ไม่สามารถเปิดกล้องได้${detail}`;
}

export function createQrScanner({
  dialog,
  video,
  message,
  cameraPicker,
  cameraSelect,
  canvas,
  onScan,
  windowRef = globalThis.window,
  navigatorRef = globalThis.navigator,
  storage,
  storageKey = CAMERA_STORAGE_KEY,
}) {
  let stream = null;
  let frameId = null;
  let generation = 0;
  let imageGeneration = 0;
  let active = false;
  let lastScanAt = 0;
  let barcodeDetector = null;
  let zxingReader = null;
  let decoderSetup = null;
  const canvasContext = canvas?.getContext('2d', { willReadFrequently: true }) || null;

  function getStorage() {
    if (storage) return storage;
    try {
      return windowRef.localStorage;
    } catch {
      return null;
    }
  }

  function getRememberedDeviceId() {
    try {
      return getStorage()?.getItem(storageKey) || '';
    } catch {
      return '';
    }
  }

  function rememberDeviceId(deviceId) {
    if (!deviceId) return;
    try {
      getStorage()?.setItem(storageKey, deviceId);
    } catch (error) {
      console.warn('บันทึกกล้องที่เลือกไว้ไม่สำเร็จ', error);
    }
  }

  async function getCameraStream(constraints) {
    return navigatorRef.mediaDevices.getUserMedia(constraints);
  }

  function withCameraResolution(videoConstraints) {
    return { video: { ...CAMERA_RESOLUTION, ...videoConstraints } };
  }

  async function requestCamera(deviceId = '') {
    if (deviceId) {
      return getCameraStream(withCameraResolution({ deviceId: { exact: deviceId } }));
    }

    let lastError;
    const rememberedDeviceId = getRememberedDeviceId();
    if (rememberedDeviceId) {
      try {
        return await getCameraStream(withCameraResolution({ deviceId: { exact: rememberedDeviceId } }));
      } catch (error) {
        if (isPermissionError(error)) throw error;
        lastError = error;
      }
    }

    try {
      return await getCameraStream(withCameraResolution({ facingMode: { ideal: 'environment' } }));
    } catch (error) {
      if (isPermissionError(error)) throw error;
      lastError = error;
    }

    try {
      return await getCameraStream(withCameraResolution({}));
    } catch (error) {
      if (isPermissionError(error)) throw error;
      lastError = error;
    }

    let devices = [];
    try {
      devices = await navigatorRef.mediaDevices.enumerateDevices();
    } catch (error) {
      lastError = error;
    }
    const cameras = devices.filter(device => device.kind === 'videoinput' && device.deviceId);
    for (const camera of cameras) {
      try {
        return await getCameraStream(withCameraResolution({ deviceId: { exact: camera.deviceId } }));
      } catch (error) {
        if (isPermissionError(error)) throw error;
        lastError = error;
      }
    }

    throw lastError || new Error('ไม่พบอุปกรณ์กล้องที่เปิดใช้งานได้');
  }

  async function initializeDecoders() {
    if (!decoderSetup) {
      decoderSetup = (async () => {
        const zxing = windowRef.ZXingBrowser;
        if (zxing?.BrowserMultiFormatReader && zxing.BarcodeFormat) {
          try {
            zxingReader = new zxing.BrowserMultiFormatReader();
            zxingReader.possibleFormats = [
              zxing.BarcodeFormat.CODE_39,
              zxing.BarcodeFormat.CODE_128,
              zxing.BarcodeFormat.QR_CODE,
            ];
          } catch (error) {
            console.warn('เตรียมตัวอ่านบาร์โค้ดในเครื่องไม่สำเร็จ', error);
            zxingReader = null;
          }
        }

        const Detector = windowRef.BarcodeDetector;
        if (Detector?.getSupportedFormats) {
          try {
            const availableFormats = await Detector.getSupportedFormats();
            const formats = BARCODE_FORMATS.filter(format => availableFormats.includes(format));
            if (formats.length) barcodeDetector = new Detector({ formats });
          } catch (error) {
            console.info('เบราว์เซอร์ไม่รองรับ BarcodeDetector; ใช้ตัวอ่านภายในระบบแทน', error);
          }
        }
      })();
    }

    await decoderSetup;
    return Boolean(zxingReader || barcodeDetector);
  }

  async function enableContinuousFocus(videoTrack) {
    try {
      await videoTrack?.applyConstraints?.({ advanced: [{ focusMode: 'continuous' }] });
    } catch (error) {
      console.info('กล้องนี้ไม่รองรับการโฟกัสต่อเนื่อง', error);
    }
  }

  function stopTracks(cameraStream) {
    cameraStream?.getTracks?.().forEach(track => track.stop());
  }

  function updateCameraOptions(devices, selectedDeviceId = '') {
    if (!cameraSelect || !cameraPicker) return;
    const cameras = devices.filter(device => device.kind === 'videoinput');
    const uniqueCameras = cameras.filter((camera, index) =>
      camera.deviceId && cameras.findIndex(item => item.deviceId === camera.deviceId) === index);
    cameraPicker.hidden = uniqueCameras.length < 2;
    cameraSelect.replaceChildren();
    for (const [index, camera] of uniqueCameras.entries()) {
      const option = cameraSelect.ownerDocument.createElement('option');
      option.value = camera.deviceId;
      option.textContent = camera.label || `กล้อง ${index + 1}`;
      cameraSelect.append(option);
    }
    if (selectedDeviceId) cameraSelect.value = selectedDeviceId;
  }

  async function decodeImage(image, width, height, targetOnly = false) {
    const sourceWidth = targetOnly ? Math.round(width * 0.9) : width;
    const sourceHeight = targetOnly ? Math.round(height * 0.28) : height;
    const sourceX = Math.round((width - sourceWidth) / 2);
    const sourceY = Math.round((height - sourceHeight) / 2);
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    canvasContext.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      targetWidth,
      targetHeight,
    );

    if (barcodeDetector) {
      try {
        const detections = await barcodeDetector.detect(canvas);
        const detection = detections.find(item => BARCODE_FORMATS.includes(item.format) && item.rawValue);
        if (detection) return detection.rawValue;
      } catch (error) {
        console.info('BarcodeDetector ไม่พบรหัสในภาพนี้; ลองอ่านด้วย ZXing', error);
      }
    }

    if (zxingReader) {
      try {
        const result = zxingReader.decodeFromCanvas(canvas);
        const rawValue = result?.getText?.() || result?.text || '';
        if (rawValue) return rawValue;
      } catch (error) {
        if (!['NotFoundException', 'ChecksumException', 'FormatException'].includes(error?.name)) {
          console.warn('ตัวอ่าน ZXing ประมวลผลภาพไม่สำเร็จ', error);
        }
      }
    }

    if (typeof windowRef.jsQR !== 'function') return '';
    const pixels = canvasContext.getImageData(0, 0, targetWidth, targetHeight);
    return windowRef.jsQR(pixels.data, targetWidth, targetHeight, { inversionAttempts: 'attemptBoth' })?.data || '';
  }

  function processScanValue(rawValue) {
    const hn = extractHnFromScan(rawValue);
    if (!hn) {
      message.textContent = 'อ่านบาร์โค้ดได้ แต่ไม่พบค่า HN ที่ถูกต้อง';
      return false;
    }
    stop();
    onScan(hn, String(rawValue));
    return true;
  }

  function scheduleScan(currentGeneration) {
    if (!active || currentGeneration !== generation) return;
    frameId = windowRef.requestAnimationFrame(() => scanFrame(currentGeneration));
  }

  async function scanFrame(currentGeneration) {
    if (!active || currentGeneration !== generation) return;
    const width = video.videoWidth;
    const height = video.videoHeight;
    const now = windowRef.performance?.now?.() ?? Date.now();

    if (video.readyState >= 2 && width > 0 && height > 0 && now - lastScanAt >= 140) {
      lastScanAt = now;
      try {
        const rawValue = await decodeImage(video, width, height, true);
        if (currentGeneration !== generation) return;
        if (rawValue && processScanValue(rawValue)) return;
      } catch (error) {
        stop({ closeDialog: false });
        message.textContent = `อ่านภาพจากกล้องไม่สำเร็จ: ${error.message || error}`;
        return;
      }
    }
    scheduleScan(currentGeneration);
  }

  async function start(deviceId = '') {
    stop({ closeDialog: false });
    const currentGeneration = generation;
    if (!windowRef.isSecureContext) {
      message.textContent = 'เบราว์เซอร์อนุญาตให้เปิดกล้องเฉพาะ localhost หรือเว็บไซต์ HTTPS เท่านั้น';
      return false;
    }
    if (!navigatorRef.mediaDevices?.getUserMedia) {
      message.textContent = 'เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง';
      return false;
    }
    if (!canvas || !canvasContext) {
      message.textContent = 'เบราว์เซอร์ไม่สามารถเตรียมพื้นที่อ่านภาพ QR ได้';
      return false;
    }
    if (!await initializeDecoders()) {
      message.textContent = 'โหลดตัวอ่านบาร์โค้ดภายในระบบไม่สำเร็จ กรุณารีโหลดหน้าเว็บ';
      return false;
    }

    message.textContent = 'กำลังเปิดกล้อง...';
    try {
      stream = await requestCamera(deviceId);
      if (currentGeneration !== generation) {
        stopTracks(stream);
        stream = null;
        return false;
      }
      video.srcObject = stream;
      await enableContinuousFocus(stream.getVideoTracks?.()[0]);
      await video.play();
      if (currentGeneration !== generation) {
        stopTracks(stream);
        stream = null;
        video.srcObject = null;
        return false;
      }
      active = true;
      lastScanAt = 0;

      const videoTrack = stream.getVideoTracks?.()[0];
      const selectedDeviceId = videoTrack?.getSettings?.().deviceId || deviceId;
      rememberDeviceId(selectedDeviceId);
      try {
        const devices = await navigatorRef.mediaDevices.enumerateDevices();
        if (currentGeneration !== generation) return false;
        updateCameraOptions(devices, selectedDeviceId);
      } catch (error) {
        console.warn('ดึงรายการกล้องไม่สำเร็จ', error);
      }
      if (currentGeneration !== generation) return false;
      message.textContent = 'กำลังสแกน QR Code...';
      scheduleScan(currentGeneration);
      return true;
    } catch (error) {
      stop({ closeDialog: false });
      message.textContent = cameraErrorText(error);
      return false;
    }
  }

  async function loadImage(file) {
    if (typeof windowRef.createImageBitmap === 'function') {
      const bitmap = await windowRef.createImageBitmap(file);
      return { image: bitmap, cleanup: () => bitmap.close?.() };
    }

    const objectUrl = windowRef.URL.createObjectURL(file);
    try {
      const image = new windowRef.Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('ไม่สามารถเปิดไฟล์รูปภาพได้'));
        image.src = objectUrl;
      });
      return { image, cleanup: () => windowRef.URL.revokeObjectURL(objectUrl) };
    } catch (error) {
      windowRef.URL.revokeObjectURL(objectUrl);
      throw error;
    }
  }

  async function scanImage(file) {
    if (!file) return false;
    stop({ closeDialog: false });
    const currentImageGeneration = ++imageGeneration;
    if (!canvas || !canvasContext || !await initializeDecoders()) {
      message.textContent = 'โหลดตัวอ่านบาร์โค้ดภายในระบบไม่สำเร็จ กรุณารีโหลดหน้าเว็บ';
      return false;
    }

    message.textContent = 'กำลังอ่าน QR จากรูปภาพ...';
    let loadedImage;
    try {
      loadedImage = await loadImage(file);
      if (currentImageGeneration !== imageGeneration) return false;
      const image = loadedImage.image;
      const rawValue = await decodeImage(image, image.width, image.height);
      if (!rawValue) {
        message.textContent = 'ไม่พบบาร์โค้ดหรือ QR Code ในรูปภาพนี้';
        return false;
      }
      return processScanValue(rawValue);
    } catch (error) {
      if (currentImageGeneration === imageGeneration) {
        const name = error?.name || 'ImageError';
        const detail = error?.message ? `: ${error.message}` : '';
        message.textContent = `อ่านไฟล์รูป QR ไม่สำเร็จ (${name})${detail}`;
      }
      return false;
    } finally {
      loadedImage?.cleanup();
    }
  }

  function stop({ closeDialog = true } = {}) {
    generation += 1;
    imageGeneration += 1;
    active = false;
    if (frameId !== null) {
      windowRef.cancelAnimationFrame(frameId);
      frameId = null;
    }
    stopTracks(stream);
    stream = null;
    video.pause();
    video.srcObject = null;
    updateCameraOptions([]);
    if (closeDialog && dialog.open) dialog.close();
  }

  async function switchCamera(deviceId) {
    stop({ closeDialog: false });
    return start(deviceId);
  }

  return { start, stop, switchCamera, scanImage };
}
