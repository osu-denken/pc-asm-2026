import qrcode from 'qrcode-generator';
import { allPieces } from './parts.js';

// QRの中身は「PART:種類:ID」。種類が入れる場所、ID がストレージの中身（001 ハードディスク / 002 SSD）を表す
function render() {
  const copies = Math.min(50, Math.max(1, parseInt(document.getElementById('copies').value, 10) || 1));
  let html = '';
  for (let i = 0; i < copies; i++) {
    for (const { name, type, id } of allPieces()) {
      const code = `PART:${type}:${id}`;
      const qr = qrcode(0, 'M');
      qr.addData(code);
      qr.make();
      html += `<div class="card">${name}<img src="${qr.createDataURL(8, 2)}"><small>${code}</small></div>`;
    }
  }
  document.getElementById('cards').innerHTML = html;
}

document.getElementById('form').addEventListener('submit', e => { e.preventDefault(); render(); });
render();
