import qrcode from 'qrcode-generator';
import { allPieces } from './parts.js';

// QRの中身は「PART:種類:ID」（「完成」カードは PC:DONE）。種類が入れる場所、ID がストレージの中身（001 ハードディスク / 002 SSD）を表す
function card(name, code) {
  const qr = qrcode(0, 'M');
  qr.addData(code);
  qr.make();
  return `<div class="card">${name}<img src="${qr.createDataURL(8, 2)}"><small>${code}</small></div>`;
}

function render() {
  const copies = Math.min(50, Math.max(1, parseInt(document.getElementById('copies').value, 10) || 1));
  let html = '';
  for (let i = 0; i < copies; i++) {
    for (const { name, type, id } of allPieces()) {
      html += card(name, `PART:${type}:${id}`);
    }
    html += card('完成', 'PC:DONE');
  }
  document.getElementById('cards').innerHTML = html;
}

document.getElementById('size').addEventListener('change', e => { document.body.className = e.target.value; });
document.getElementById('form').addEventListener('submit', e => { e.preventDefault(); render(); });
render();
