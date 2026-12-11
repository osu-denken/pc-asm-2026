// パーツの定義（data/parts.json）まわり
// QRの中身は「PART:種類:ID」（例：PART:CPU:001）。種類が入れる場所を表し、
// variants があるパーツ（ストレージ）は ID で中身（ハードディスク / SSD）を区別する
import data from './data/parts.json';

export const PARTS = data.parts;
export const TIME_LIMIT = data.timeLimit;

// CSS変数の url() はCSSファイル基準で解決されるので、ページ基準の絶対URLにして渡す
export const cssUrl = path => `url('${new URL(path, location.href)}')`;

// QRの種類とIDから、実際のパーツ（ストレージなら ハードディスク か SSD）を求める
export function pieceOf(type, id) {
  const part = PARTS[type];
  if (!part) return null;
  if (!part.variants) return { type, id, ...part };
  const variant = part.variants[id];
  return variant && { type, id, ...part, ...variant };
}

// その場所に入るパーツの一覧（variants がなければ 1 つだけ）
export function variantsOf(type) {
  const ids = PARTS[type].variants ? Object.keys(PARTS[type].variants) : ['001'];
  return ids.map(id => pieceOf(type, id));
}

export const allPieces = () => Object.keys(PARTS).flatMap(variantsOf);

// マザボ画像（空・完成・SSD入りなど）の一覧
export const boardImages = () => [data.images.empty, data.images.full, ...allPieces().map(p => p.image).filter(Boolean)];

export function setBoardImages(root) {
  root.style.setProperty('--empty', cssUrl(data.images.empty));
  root.style.setProperty('--full', cssUrl(data.images.full));
}

// パーツの位置と画像をCSS変数にする
export function areaStyle(piece) {
  const { area, image } = piece;
  return `--x:${area.x};--y:${area.y};--w:${area.w};--h:${area.h};` + (image ? `--img:${cssUrl(image)};` : '');
}

// 画像上の縦横比（%なので w:h がそのまま比率）を保ったサムネイル
export function thumb(piece) {
  const ratio = piece.area.w / piece.area.h;
  return `<div class="thumb"><div class="crop" style="${areaStyle(piece)}--r:${ratio}"></div></div>`;
}

// 完成に必要なパーツ（optional でないもの）
export const REQUIRED = Object.keys(PARTS).filter(type => !PARTS[type].optional);
export const isRequiredDone = installed => REQUIRED.every(type => installed.some(p => p.type === type));

// スコア：基本点＋任意パーツの点数＋残り時間の点数。過去の記録も計算できるよう、boot 名の一覧から求める
export function scoreOf(time, boots) {
  const bonus = allPieces().filter(p => p.score && boots.includes(p.boot)).reduce((sum, p) => sum + p.score, 0);
  const left = Math.max(0, TIME_LIMIT - time);
  return data.score.base + bonus + Math.round(left * data.score.perSecondLeft);
}

// 性能ゲージ（0〜100）と、一番低いゲージを上げる方法の一言
export function gaugesOf(installed) {
  const gauges = Object.entries(data.gauges).map(([key, g]) => {
    const value = installed.reduce((v, p) => v + (p.gauge?.[key] ?? 0), g.base);
    return { key, label: g.label, up: g.up, value: Math.min(100, Math.max(0, value)) };
  });
  // 低いゲージから順に、上げる方法が見つかったものを使う
  for (const g of [...gauges].sort((a, b) => a.value - b.value)) {
    const best = improvements(installed, g.key).sort((a, b) => b.delta - a.delta)[0];
    if (best) return { gauges, hint: `${best.text}、${g.up}` };
  }
  return { gauges, hint: '' };
}

// 構成を1か所変えたときに、そのゲージが上がる方法の一覧
function improvements(installed, key) {
  const g = p => p.gauge?.[key] ?? 0;
  const list = [];
  for (const type in PARTS) {
    const current = installed.find(p => p.type === type);
    if (!current) {
      // 入れていない任意パーツを入れる
      if (PARTS[type].optional) for (const p of variantsOf(type)) list.push({ delta: g(p), text: `${p.name}を入れると` });
      continue;
    }
    // 別の種類（ハードディスク → SSD など）に替える
    for (const p of variantsOf(type)) if (p.id !== current.id) list.push({ delta: g(p) - g(current), text: `${p.name}にすると` });
    // 任意パーツを外す
    if (PARTS[type].optional) list.push({ delta: -g(current), text: `${current.name}を外すと` });
  }
  return list.filter(x => x.delta > 0);
}
