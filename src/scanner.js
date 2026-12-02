// カメラ＆QR読み取り（BarcodeDetector があれば使い、なければ jsQR）
import jsQR from 'jsqr';

let stream, detector;
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });

// video にカメラ映像を出し、isActive() の間に読めたQRを onText に渡す。カメラが使えなければ false
export async function startScanner(video, onText, isActive) {
  if (stream) return true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  } catch {
    return false;
  }
  video.srcObject = stream;
  await video.play();
  if ('BarcodeDetector' in window) detector = new BarcodeDetector({ formats: ['qr_code'] });

  const loop = async () => {
    if (isActive() && video.videoWidth) {
      const text = await read(video);
      if (text) onText(text);
    }
    setTimeout(loop, 100);
  };
  loop();
  return true;
}

async function read(video) {
  if (detector) {
    const codes = await detector.detect(video).catch(() => []);
    return codes[0]?.rawValue;
  }
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  ctx.drawImage(video, 0, 0);
  return jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
}
