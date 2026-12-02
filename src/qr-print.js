import qrcode from 'qrcode-generator';
import data from './data/parts.json';

// QRの中身は「PART:種類:ID」。パーツ一覧は data/parts.json
function render() {
  const base = parseInt(document.getElementById('id').value, 10) || 1;
  const sets = parseInt(document.getElementById('sets').value, 10) || 1;
  let html = '';
  for (let i = 0; i < sets; i++) {
    const id = String(base + i).padStart(3, '0');
    for (const type in data.parts) {
      const code = `PART:${type}:${id}`;
      const qr = qrcode(0, 'M');
      qr.addData(code);
      qr.make();
      html += `<div class="card">${data.parts[type].name}<img src="${qr.createDataURL(8, 2)}"><small>${code}</small></div>`;
    }
  }
  document.getElementById('cards').innerHTML = html;
}

document.getElementById('form').addEventListener('submit', e => { e.preventDefault(); render(); });
render();
