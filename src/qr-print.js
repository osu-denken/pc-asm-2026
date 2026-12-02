import qrcode from 'qrcode-generator';
import data from './data/parts.json';

// QRの中身は「PART:種類:ID」。種類が入れる場所、ID がストレージの中身（001 ハードディスク / 002 SSD）を表す
const cards = Object.entries(data.parts).flatMap(([type, p]) =>
  p.variants
    ? Object.entries(p.variants).map(([id, v]) => ({ name: v.name, code: `PART:${type}:${id}` }))
    : [{ name: p.name, code: `PART:${type}:001` }]);

function render() {
  const copies = parseInt(document.getElementById('copies').value, 10) || 1;
  let html = '';
  for (let i = 0; i < copies; i++) {
    for (const { name, code } of cards) {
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
