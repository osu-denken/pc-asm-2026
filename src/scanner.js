// カメラ＆QR読み取り（BarcodeDetector があれば使い、なければ jsQR）
import jsQR from 'jsqr';

const CROP = 0.68; // 読み取る範囲（映像の幅・高さに対する割合）
let stream, detector;
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });

// video にカメラ映像を出し、isActive() の間に読めたQRを onText に渡す。カメラが使えなければ false
export async function startScanner(video, onText, isActive, size = { width: 640, height: 480 }) {
  if (stream) return true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: size.width, height: size.height } });
  } catch {
    return false;
  }
  // オートフォーカスに対応したカメラなら、常にピントを合わせ続けるようにする
  const [track] = stream.getVideoTracks();
  if (track.getCapabilities?.().focusMode?.includes('continuous')) {
    await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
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
  // 画面の白枠（四辺から16%内側）に合わせて中央だけを読む。範囲が狭いほど1回の読み取りが速い
  const w = Math.round(video.videoWidth * CROP), h = Math.round(video.videoHeight * CROP);
  canvas.width = w;
  canvas.height = h;
  ctx.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, w, h);
  // カードは白地に黒のQRなので、色を反転した読み取りは行わない（読み取り時間が約半分になる）
  return jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data;
}
