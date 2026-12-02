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
