// Camera barcode scanning using the browser's built-in BarcodeDetector (Chrome on Android).
// Needs a secure context (https or localhost) for camera access.

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code', 'data_matrix', 'code_128', 'code_39'];
const REPEAT_AFTER_MS = 3000;

export function scanningSupport() {
  if (!window.isSecureContext) {
    return {
      ok: false,
      reason: 'Scanning isn’t set up for this address yet. You can still search by name or type the barcode number.',
    };
  }
  if (!navigator.mediaDevices?.getUserMedia || !('BarcodeDetector' in window)) {
    return { ok: false, reason: 'This browser can’t scan barcodes. Try Chrome, or search by name or type the barcode number.' };
  }
  return { ok: true, reason: '' };
}

/**
 * Start scanning into `video`. Calls `onCode(code)` for each detected code (the same code again
 * only after a few seconds). `onEnded` fires if the camera is taken away, for example when the
 * tab goes to the background. Returns { stop() }. Throws a friendly Error if it can't start,
 * and never leaves the camera running when it does.
 */
export async function startScanner(video, onCode, onEnded) {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch (err) {
    const blocked = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
    throw new Error(
      blocked
        ? 'Camera access is blocked. Allow the camera for this site in your browser settings.'
        : 'No camera could be started on this device.',
    );
  }

  let stopped = false;
  const stop = () => {
    stopped = true;
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };

  let detector;
  try {
    video.srcObject = stream;
    video.setAttribute('playsinline', '');
    await video.play();
    const supported = (await window.BarcodeDetector.getSupportedFormats?.()) ?? FORMATS;
    const formats = FORMATS.filter((f) => supported.includes(f));
    if (formats.length === 0) throw new Error('no formats');
    detector = new window.BarcodeDetector({ formats });
  } catch {
    stop();
    throw new Error('The camera started, but this browser can’t read barcodes from it.');
  }

  stream.getVideoTracks()[0]?.addEventListener('ended', () => {
    if (stopped) return;
    stop();
    onEnded?.();
  });

  let last = '';
  let lastAt = 0;
  const tick = async () => {
    if (stopped) return;
    try {
      const found = await detector.detect(video);
      const code = found[0]?.rawValue;
      const now = Date.now();
      if (code && !stopped && (code !== last || now - lastAt > REPEAT_AFTER_MS)) {
        last = code;
        lastAt = now;
        onCode(code);
      }
    } catch {
      /* a single failed frame is fine */
    }
    if (!stopped) setTimeout(tick, 220);
  };
  tick();

  return { stop };
}
