import jsQR from 'jsqr';
import './style.css';
import data from './data/parts.json';
import config from './data/config.json';
import { Ranking } from './ranking.js';

// QRの中身は「PART:種類:ID」（例：PART:CPU:001）。パーツや画像の設定は data/parts.json
// 種類が入れる場所を表し、variants があるパーツ（ストレージ）は ID で中身（ハードディスク / SSD）を区別する
const PARTS = data.parts;
const TIME_LIMIT = data.timeLimit;
const RING = 264; // タイマー円周（2π×42）

let order = [], installed = [], step = 0, startedAt = 0, timer = null, playing = false;
let lastCode = '', lastAt = 0;
let lastRecord = null, returnTimer = null;
const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const icon = name => `<svg><use href="#i-${name}"/></svg>`;
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// CSS変数の url() はCSSファイル基準で解決されるので、ページ基準の絶対URLにして渡す
const cssUrl = path => `url('${new URL(path, location.href)}')`;

// QRの種類とIDから、実際のパーツ（ストレージなら ハードディスク か SSD）を求める
function pieceOf(type, id) {
  const part = PARTS[type];
  if (!part) return null;
  if (!part.variants) return { type, id, ...part };
  const variant = part.variants[id];
  return variant && { type, id, ...part, ...variant };
}
// 印刷やテスト用に、すべてのパーツをカード単位で並べる
const allPieces = () => Object.entries(PARTS).flatMap(([type, p]) =>
  p.variants ? Object.keys(p.variants).map(id => pieceOf(type, id)) : [pieceOf(type, '001')]);
const variantsOf = type => PARTS[type].variants ? Object.keys(PARTS[type].variants).map(id => pieceOf(type, id)) : [pieceOf(type, '001')];

// パーツの位置と画像をCSS変数にする
function areaStyle(piece) {
  const { area, image } = piece;
  return `--x:${area.x};--y:${area.y};--w:${area.w};--h:${area.h};` + (image ? `--img:${cssUrl(image)};` : '');
}

// 画像上の縦横比（%なので w:h がそのまま比率）を保って表示する
function thumb(piece) {
  const ratio = piece.area.w / piece.area.h;
  return `<div class="thumb"><div class="crop" style="${areaStyle(piece)}--r:${ratio}"></div></div>`;
}

document.documentElement.style.setProperty('--empty', cssUrl(data.images.empty));
document.documentElement.style.setProperty('--full', cssUrl(data.images.full));

// スタート画面のパーツ紹介とマザボのスロットを作る
for (const piece of allPieces()) {
  $('part-list').insertAdjacentHTML('beforeend', `<div class="part-item">${thumb(piece)}${piece.name}</div>`);
}
for (const type in PARTS) {
  $('board').insertAdjacentHTML('beforeend', `<div class="slot" id="slot-${type}"></div>`);
}

// 毎回ちがう順番にする（前回と同じパーツから始まらないようにする）
function shuffle(list) {
  const prevFirst = order[0];
  do {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  } while (list[0] === prevFirst);
  return list;
}

function show(id) {
  for (const s of ['start', 'game', 'result']) $(s).classList.toggle('hidden', s !== id);
}

function showStart() {
  clearInterval(returnTimer);
  renderRanking($('start-ranking'));
  show('start');
}

async function startGame() {
  clearInterval(returnTimer);
  order = shuffle(Object.keys(PARTS));
  installed = [];
  step = 0;
  for (const type in PARTS) {
    const slot = $('slot-' + type);
    slot.className = 'slot';
    slot.innerHTML = '';
    slot.style.cssText = areaStyle(variantsOf(type)[0]);
  }
  setTimer(TIME_LIMIT);
  show('game');
  nextPart();
  await startCamera();

  $('count').classList.remove('hidden');
  for (const n of [3, 2, 1]) { $('count').textContent = n; beep(440); await wait(700); }
  $('count').classList.add('hidden');
  beep(880);

  startedAt = performance.now();
  playing = true;
  clearInterval(timer);
  timer = setInterval(() => {
    const left = Math.max(0, TIME_LIMIT - elapsed());
    setTimer(left);
    if (left <= 0) finish(false);
  }, 100);
}

function setTimer(left) {
  $('time').textContent = Math.ceil(left);
  $('timer-bar').style.strokeDashoffset = RING * (1 - left / TIME_LIMIT);
  $('timer').classList.toggle('hurry', left <= 10);
}

function nextPart() {
  const type = order[step], part = PARTS[type];
  document.querySelectorAll('.slot').forEach(s => { s.classList.remove('target'); s.innerHTML = ''; });
  const slot = $('slot-' + type);
  slot.classList.add('target');
  const below = part.area.y < 10;
  slot.innerHTML = `<div class="slot-label${below ? ' below' : ''}">${part.name} をここに入れよう</div>`;
  $('order-img').innerHTML = variantsOf(type).map(thumb).join('');
  $('order-name').textContent = part.name;
  $('order-desc').textContent = part.desc;
}

function elapsed() { return (performance.now() - startedAt) / 1000; }

function toast(text, kind) {
  const t = $('toast');
  t.innerHTML = icon(kind === 'ok' ? 'check' : 'close') + text;
  t.className = kind;
  void t.offsetWidth;
  t.classList.add('show');
}

function onScan(text) {
  if (!playing) return;
  const code = text.trim().toUpperCase();
  const now = Date.now();
  if (code === lastCode && now - lastAt < 1500) return;
  lastCode = code; lastAt = now;

  const [head, type, id] = code.split(':');
  const piece = head === 'PART' && pieceOf(type, id);
  if (!piece) return;

  if (type === order[step]) {
    beep(880); setTimeout(() => beep(1320), 90);
    // かざしたパーツの画像（SSD かハードディスクか）でスロットを埋める
    const slot = $('slot-' + type);
    slot.style.cssText = areaStyle(piece);
    slot.className = 'slot crop done';
    slot.innerHTML = '';
    installed.push(piece);
    toast(`${piece.name} OK`, 'ok');
    step++;
    if (step === order.length) finish(true); else nextPart();
  } else if (order.indexOf(type) < step) {
    beep(160);
    toast(`${piece.name} はもう入れたよ`, 'ng');
  } else {
    beep(160);
    toast(`それは ${piece.name}`, 'ng');
  }
}

async function finish(cleared) {
  playing = false;
  clearInterval(timer);
  const sec = Number(elapsed().toFixed(1));
  $('result-board').classList.toggle('fail', !cleared);
  $('pc-name').value = '';
  $('name-field').classList.toggle('hidden', !cleared);
  if (cleared) {
    lastRecord = Ranking.add(sec, installed.map(p => p.boot));
    await wait(900);
    await bootSequence();
    $('result-title').textContent = 'パソコン完成！';
    $('result-time').innerHTML = `${sec}<small>秒</small>`;
    $('result-rank').textContent = `${Ranking.rankOf(lastRecord.id)}位 / ${Ranking.count()}台中`;
    $('result-sub').textContent = '';
  } else {
    lastRecord = null;
    beep(200);
    $('result-title').textContent = 'タイムアップ';
    $('result-time').innerHTML = `${step}<small>/ ${order.length} パーツ</small>`;
    $('result-rank').textContent = '';
    $('result-sub').textContent = 'もう一回チャレンジしてみよう。';
  }
  renderRanking($('result-ranking'));
  show('result');
  startReturnTimer();
}

// 一定時間でスタート画面に戻る。名前の入力中は止めて、入力が終わったら数え直す
function startReturnTimer() {
  let left = config.resultReturnSec;
  const note = () => { $('return-note').textContent = `${left}秒後にスタート画面にもどります`; };
  note();
  clearInterval(returnTimer);
  returnTimer = setInterval(() => {
    if (document.activeElement === $('pc-name')) { left = config.resultReturnSec; note(); return; }
    if (--left <= 0) showStart(); else note();
  }, 1000);
}

$('pc-name').addEventListener('input', e => {
  if (!lastRecord) return;
  Ranking.rename(lastRecord.id, e.target.value.trim());
  renderRanking($('result-ranking'));
});
$('pc-name').addEventListener('change', () => Ranking.push());
$('pc-name').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });

function renderRanking(el) {
  const n = config.rankingTop;
  const list = Ranking.top(n);
  const row = (r, rank) => `<li class="${r.id === lastRecord?.id ? 'me' : ''}"><span class="rank">${rank}位</span>` +
    `<span class="name">${esc(r.name || 'ななしのパソコン')}</span><span class="time">${r.time.toFixed(1)}秒</span></li>`;
  let html = list.map((r, i) => row(r, i + 1)).join('');
  const myRank = lastRecord && el.id === 'result-ranking' ? Ranking.rankOf(lastRecord.id) : 0;
  if (myRank > n) html += `<li class="gap">…</li>` + row({ ...lastRecord, name: $('pc-name').value.trim() }, myRank);
  el.innerHTML = `<h2>ランキング TOP${n}</h2>` + (list.length ? `<ol>${html}</ol>` : `<div class="empty">まだ記録がありません</div>`);
}

async function bootSequence() {
  const lines = ['Monoichi BIOS v1.0', '', ...installed.map(p => p.boot.padEnd(16, '.') + ' OK'), '', 'Starting PC...'];
  const el = $('boot');
  el.textContent = '';
  el.classList.remove('hidden');
  for (const line of lines) { el.textContent += line + '\n'; beep(1200); await wait(180); }
  beep(523); setTimeout(() => beep(784), 150); setTimeout(() => beep(1047), 300);
  await wait(900);
  el.classList.add('hidden');
}

// 効果音
let audio;
function beep(freq) {
  audio ??= new AudioContext();
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(.15, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .2);
  osc.connect(gain).connect(audio.destination);
  osc.start(); osc.stop(audio.currentTime + .2);
}

// カメラ＆QR読み取り
let stream, detector;
async function startCamera() {
  if (stream) return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  } catch (e) {
    $('cam-note').textContent = `カメラが使えません（キー1〜${allPieces().length}でテスト可）`;
    return;
  }
  $('video').srcObject = stream;
  await $('video').play();
  if ('BarcodeDetector' in window) detector = new BarcodeDetector({ formats: ['qr_code'] });
  scanLoop();
}

const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
async function scanLoop() {
  const v = $('video');
  if (playing && v.videoWidth) {
    let text = null;
    if (detector) {
      const codes = await detector.detect(v).catch(() => []);
      text = codes[0]?.rawValue;
    } else {
      canvas.width = v.videoWidth; canvas.height = v.videoHeight;
      ctx.drawImage(v, 0, 0);
      text = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
    }
    if (text) onScan(text);
  }
  setTimeout(scanLoop, 100);
}

// テスト用：数字キーでQR読み取りの代わり（名前入力中は無効）
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  const piece = allPieces()[e.key - 1];
  if (piece) onScan(`PART:${piece.type}:${piece.id}`);
});

document.querySelectorAll('.btn-start').forEach(b => b.addEventListener('click', startGame));
$('export').addEventListener('click', () => Ranking.exportCsv());

Ranking.init({ url: import.meta.env.VITE_SYNC_URL, token: import.meta.env.VITE_SYNC_TOKEN });
showStart();
