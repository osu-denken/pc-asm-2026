import './style.css';
import config from './data/config.json';
import { PARTS, TIME_LIMIT, pieceOf, variantsOf, allPieces, boardImages, setBoardImages, cssUrl, areaStyle, thumb, REQUIRED, isRequiredDone, scoreOf, gaugesOf } from './parts.js';
import { Ranking } from './ranking.js';
import { startScanner } from './scanner.js';
import { sound } from './sound.js';

const RING = 264; // タイマー円周（2π×42）
const SLIDE_MS = 3000; // スタート画面のマザボ画像を切り替える間隔
const VARIANT_MS = 1500; // ストレージ（ハードディスク / SSD）の画像を切り替える間隔
const DONE_CODE = 'PC:DONE'; // 「完成」カードのQR
const SCAN_COOLDOWN_MS = 1500; // 同じQRを続けて読んだときに無視する時間
const IDLE_MS = 10_000; // 名前入力が止まってから自動で戻る数え直しを再開するまで

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const icon = name => `<svg><use href="#i-${name}"/></svg>`;
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// starting: カウントダウン中（スタートの二重押し防止）、playing: QRを受け付けている間
const game = { order: [], installed: [], step: 0, startedAt: 0, timer: null, starting: false, playing: false };
let lastScan = { code: '', at: 0 };
let lastRecord = null, lastInputAt = 0, returnTimer = null, slideTimer = null, variantTimer = null;

setBoardImages(document.documentElement);

// container の子要素を順番に .active にして切り替える。止めるための interval ID を返す
// 直前のものには .prev を付けるので、CSS で下に残しておけば上から重ねるように切り替えられる
function rotate(container, ms) {
  const items = [...container.children];
  items.forEach((el, i) => { el.classList.toggle('active', i === 0); el.classList.remove('prev'); });
  if (items.length < 2) return null;
  let i = 0;
  return setInterval(() => {
    items.forEach(el => el.classList.remove('prev'));
    items[i].classList.replace('active', 'prev');
    i = (i + 1) % items.length;
    items[i].classList.add('active');
  }, ms);
}

// ===== 画面切り替え =====

function show(id) {
  for (const s of ['start', 'game', 'result']) $(s).classList.toggle('hidden', s !== id);
  clearInterval(slideTimer);
  clearInterval(returnTimer);
}

// スタート画面：マザボ画像（空 → 完成 → SSD入り…）を順番に切り替えて見せる
$('start-board').innerHTML = boardImages().map(img => `<div class="slide" style="background-image:${cssUrl(img)}"></div>`).join('');
function showStart() {
  show('start');
  lastRecord = null;
  renderRanking($('start-ranking'));
  slideTimer = rotate($('start-board'), SLIDE_MS);
}

// ===== ゲーム =====

for (const type in PARTS) $('board').insertAdjacentHTML('beforeend', `<div class="slot" id="slot-${type}"></div>`);

// 取り付け済みのパーツだけを前提とする候補からランダムに選ぶ。必須パーツを先に、任意パーツ（optional）を後にする
function shuffle(parts, prevFirst) {
  const remaining = Object.keys(parts);
  const order = [];
  const installed = new Set();
  while (remaining.length) {
    const satisfied = remaining.filter(type => (parts[type].requires ?? []).every(req => installed.has(req)));
    const required = satisfied.filter(type => !parts[type].optional);
    const ready = required.length ? required : satisfied;
    if (!ready.length) throw new Error(`Unresolved part dependencies: ${remaining.join(', ')}`);

    // 前回と同じパーツから始めない。ただし候補が1つしかない場合は許容する
    const candidates = !order.length && ready.length > 1 ? ready.filter(type => type !== prevFirst) : ready;
    const type = candidates[Math.floor(Math.random() * candidates.length)];
    order.push(type);
    installed.add(type);
    remaining.splice(remaining.indexOf(type), 1);
  }
  return order;
}

const elapsed = () => (performance.now() - game.startedAt) / 1000;

async function startGame() {
  if (game.starting || game.playing) return;
  const order = shuffle(PARTS, game.order[0]);
  game.starting = true;
  Object.assign(game, { order, installed: [], step: 0 });
  lastScan = { code: '', at: 0 };
  for (const type in PARTS) {
    const slot = $('slot-' + type);
    slot.className = 'slot';
    slot.innerHTML = '';
    slot.style.cssText = areaStyle(variantsOf(type)[0]);
  }
  setTimer(TIME_LIMIT);
  show('game');
  nextPart();
  const ok = await startScanner($('video'), onScan, () => game.playing, config.camera);
  if (!ok) $('cam-note').textContent = `カメラが使えません（キー1〜${allPieces().length}、完成は0でテスト可）`;

  $('count').classList.remove('hidden');
  for (const n of [3, 2, 1]) { $('count').textContent = n; sound.count(); await wait(700); }
  $('count').classList.add('hidden');
  sound.go();

  game.startedAt = performance.now();
  game.starting = false;
  game.playing = true;
  clearInterval(game.timer);
  game.timer = setInterval(() => {
    const left = Math.max(0, TIME_LIMIT - elapsed());
    setTimer(left);
    if (left <= 0) finish(isRequiredDone(game.installed));
  }, 100);
}

function setTimer(left) {
  $('time').textContent = Math.ceil(left);
  $('timer-bar').style.strokeDashoffset = RING * (1 - left / TIME_LIMIT);
  $('timer').classList.toggle('hurry', left <= 10);
}

const optionalPhase = () => PARTS[game.order[game.step]].optional;

function nextPart() {
  document.querySelectorAll('.slot').forEach(s => { s.classList.remove('target'); s.innerHTML = ''; });
  // 任意パーツの段階では、残りの任意パーツをまとめて示し、どれから入れても「完成」カードで終えてもよい
  const types = optionalPhase() ? game.order.slice(game.step) : [game.order[game.step]];
  for (const type of types) {
    const part = PARTS[type];
    const slot = $('slot-' + type);
    slot.classList.add('target');
    slot.innerHTML = `<div class="slot-label ${part.label ?? (part.area.y < 10 ? 'below' : '')}">${part.name} ${optionalPhase() ? 'も入れられる' : 'をここに入れよう'}</div>`;
  }
  showVariants(types.flatMap(variantsOf));
  if (optionalPhase()) {
    $('order-overline').textContent = '入れると点数アップ（なくてもOK）';
    $('order-name').textContent = types.map(t => PARTS[t].name).join(' / ');
    $('order-desc').textContent = '「完成」カードをかざすと、そこで完成になります';
  } else {
    $('order-overline').textContent = 'つぎはこれをさがそう';
    $('order-name').textContent = PARTS[types[0]].name;
    $('order-desc').textContent = PARTS[types[0]].desc;
  }
}

// つぎのパーツの画像。候補が複数（ハードディスク / SSD）なら名前付きで順番に切り替える
function showVariants(variants) {
  clearInterval(variantTimer);
  const multi = variants.length > 1;
  $('order-img').innerHTML = variants.map(p =>
    `<div class="variant">${thumb(p)}${multi ? `<span>${p.name}<small>${p.desc}</small></span>` : ''}</div>`).join('');
  variantTimer = rotate($('order-img'), VARIANT_MS);
}

function toast(text, kind) {
  const t = $('toast');
  t.innerHTML = icon(kind === 'ok' ? 'check' : 'close') + text;
  t.className = kind;
  void t.offsetWidth;
  t.classList.add('show');
}

function onScan(text) {
  if (!game.playing) return;
  const code = text.trim().toUpperCase();
  const now = Date.now();
  if (code === lastScan.code && now - lastScan.at < SCAN_COOLDOWN_MS) return;
  lastScan = { code, at: now };

  if (code === DONE_CODE) {
    if (isRequiredDone(game.installed)) return finish(true);
    sound.ng();
    const missing = REQUIRED.filter(t => !game.installed.some(p => p.type === t)).map(t => PARTS[t].name);
    return toast(`まだ ${missing.join('・')} が入っていないよ`, 'ng');
  }

  const [head, type, id] = code.split(':');
  const piece = head === 'PART' && pieceOf(type, id);
  if (!piece) return;

  // 任意パーツの段階では、残っている任意パーツのどれでも受け付ける（順番を入れ替える）
  const at = game.order.indexOf(type);
  if (at === game.step || (optionalPhase() && at > game.step)) {
    [game.order[game.step], game.order[at]] = [game.order[at], game.order[game.step]];
    sound.ok();
    // かざしたパーツの画像（SSD かハードディスクか）でスロットを埋める
    const slot = $('slot-' + type);
    slot.style.cssText = areaStyle(piece);
    slot.className = 'slot crop done';
    slot.innerHTML = '';
    game.installed.push(piece);
    toast(`${piece.name} OK`, 'ok');
    if (++game.step === game.order.length) finish(true); else nextPart();
  } else {
    sound.ng();
    toast(at < game.step ? `${piece.name} はもう入れたよ` : `それは ${piece.name}`, 'ng');
  }
}

async function finish(cleared) {
  game.playing = false;
  clearInterval(game.timer);
  clearInterval(variantTimer);
  const sec = Number(Math.min(TIME_LIMIT, elapsed()).toFixed(1));
  // 結果のマザボは、完成画像に専用画像を持つパーツ（SSD・CPUクーラー）の切り抜きを重ねる
  $('result-board').innerHTML = cleared
    ? game.installed.filter(p => p.image).map(p => `<div class="slot crop" style="${areaStyle(p)}"></div>`).join('')
    : '';
  $('result-board').classList.toggle('fail', !cleared);
  $('result-gauges').innerHTML = '';
  $('pc-name').value = '';
  $('name-field').classList.toggle('hidden', !cleared);
  if (cleared) {
    lastRecord = Ranking.add(sec, game.installed.map(p => p.boot));
    await wait(900);
    await bootSequence();
    $('result-title').textContent = 'パソコン完成！';
    $('result-time').innerHTML = `${lastRecord.score}<small>点（${sec}秒）</small>`;
    $('result-rank').textContent = `${Ranking.rankOf(lastRecord.id)}位 / ${Ranking.count()}台中`;
    $('result-sub').textContent = '';
    renderGauges();
  } else {
    lastRecord = null;
    sound.timeup();
    $('result-title').textContent = 'タイムアップ';
    const done = REQUIRED.filter(t => game.installed.some(p => p.type === t)).length;
    $('result-time').innerHTML = `${done}<small>/ ${REQUIRED.length} パーツ</small>`;
    $('result-rank').textContent = '';
    $('result-sub').textContent = 'もう一回チャレンジしてみよう。';
  }
  show('result');
  renderRanking($('result-ranking'));
  startReturnTimer();
}

async function bootSequence() {
  const lines = ['Monoichi BIOS v1.0', '', ...game.installed.map(p => p.boot.padEnd(16, '.') + ' OK'), '', 'Starting PC...'];
  const el = $('boot');
  el.textContent = '';
  el.classList.remove('hidden');
  for (const line of lines) { el.textContent += line + '\n'; sound.tick(); await wait(180); }
  sound.boot();
  await wait(900);
  el.classList.add('hidden');
}

// ===== 結果画面 =====

// 入れたパーツから決まる性能ゲージ（スコアとは無関係）
function renderGauges() {
  const { gauges, hint } = gaugesOf(game.installed);
  $('result-gauges').innerHTML = gauges.map(g =>
    `<div class="gauge"><span>${g.label}</span><div class="gauge-bar"><i style="width:${g.value}%"></i></div></div>`).join('') +
    (hint ? `<p class="hint">${hint}</p>` : '');
}

// 一定時間でスタート画面に戻る。名前を入力している間は止めて、入力が止まったら数え直す
// （カーソルを置いたまま離れても、いつかは戻るようにフォーカスではなく最後の入力で判断する）
function startReturnTimer() {
  let left = config.resultReturnSec;
  const note = () => { $('return-note').textContent = `${left}秒後にスタート画面にもどります`; };
  note();
  returnTimer = setInterval(() => {
    if (Date.now() - lastInputAt < IDLE_MS) left = config.resultReturnSec;
    else if (--left <= 0) return showStart();
    note();
  }, 1000);
}

$('pc-name').addEventListener('input', e => {
  lastInputAt = Date.now();
  if (!lastRecord) return;
  Ranking.rename(lastRecord.id, e.target.value.trim());
  renderRanking($('result-ranking'));
});
$('pc-name').addEventListener('change', () => Ranking.push());
// 日本語入力の変換確定の Enter では抜けない
$('pc-name').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); });

function renderRanking(el) {
  const n = config.rankingTop;
  const list = Ranking.top(n);
  const row = (r, rank) => `<li class="${r.id === lastRecord?.id ? 'me' : ''}"><span class="rank">${rank}位</span>` +
    `<span class="name">${esc(r.name || 'ななしのパソコン')}</span><span class="time">${r.score}点<small>（${r.time.toFixed(1)}秒）</small></span></li>`;
  let html = list.map((r, i) => row(r, i + 1)).join('');
  const myRank = lastRecord && el.id === 'result-ranking' ? Ranking.rankOf(lastRecord.id) : 0;
  if (myRank > n) html += `<li class="gap">…</li>` + row({ ...lastRecord, name: $('pc-name').value.trim() }, myRank);
  el.innerHTML = `<h2>ランキング TOP${n}</h2>` + (list.length ? `<ol>${html}</ol>` : `<div class="empty">まだ記録がありません</div>`);
}

// ===== 操作 =====

// テスト用：数字キーでQR読み取りの代わり（名前入力中は無効）
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === '0') return onScan(DONE_CODE);
  const piece = allPieces()[e.key - 1];
  if (piece) onScan(`PART:${piece.type}:${piece.id}`);
});

document.querySelectorAll('.btn-start').forEach(b => b.addEventListener('click', startGame));
$('export').addEventListener('click', () => Ranking.exportCsv());

Ranking.init({ url: import.meta.env.VITE_SYNC_URL, token: import.meta.env.VITE_SYNC_TOKEN });
showStart();
