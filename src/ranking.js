import { scoreOf } from './parts.js';

// ランキング：ブラウザ（localStorage）に保存し、同期先（.env の VITE_SYNC_URL）があればネット接続時に送る
export const Ranking = (() => {
  const KEY = 'pc-asm-ranking';
  let sync = {};

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  }
  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {}
  }
  // スコアの高い順。同点ならタイムの短い順
  const withScore = r => ({ ...r, score: scoreOf(r.time, r.parts) });
  function sorted() { return load().map(withScore).sort((a, b) => b.score - a.score || a.time - b.time); }

  function newId() {
    return crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function add(time, parts) {
    const rec = { id: newId(), time, name: '', parts, at: new Date().toISOString(), synced: false };
    const list = load();
    list.push(rec);
    save(list);
    push();
    return withScore(rec);
  }

  function rename(id, name) {
    const list = load();
    const rec = list.find(r => r.id === id);
    if (!rec) return;
    rec.name = name;
    rec.synced = false;
    save(list);
  }

  function rankOf(id) { return sorted().findIndex(r => r.id === id) + 1; }
  function top(n) { return sorted().slice(0, n); }
  function count() { return load().length; }

  // Excel で文字化けしないよう BOM 付き CSV で書き出す
  function exportCsv() {
    const esc = v => `"${String(v).replace(/"/g, '""')}"`;
    const rows = sorted().map((r, i) => [i + 1, r.name, r.score, r.time, r.parts.join(' '), r.at].map(esc).join(','));
    const csv = '﻿順位,名前,スコア,タイム(秒),パーツ,日時\n' + rows.join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `ranking-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // 未送信の記録をまとめて送る。オフラインや失敗時は次の機会に再送する
  async function push() {
    if (!sync.url || !navigator.onLine) return;
    const pending = load().filter(r => !r.synced);
    if (!pending.length) return;
    try {
      const res = await fetch(sync.url.replace(/\/$/, '') + '/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sync.token ?? ''}` },
        body: JSON.stringify(pending.map(({ synced, ...r }) => r)),
      });
      if (!res.ok) return;
      const sent = new Map(pending.map(r => [r.id, r.name]));
      const list = load();
      // 送信中に名前が変わったものは未送信のまま残す
      for (const r of list) if (sent.get(r.id) === r.name) r.synced = true;
      save(list);
    } catch {}
  }

  function init(config) {
    sync = config ?? {};
    addEventListener('online', push);
    setInterval(push, 60_000);
    push();
  }

  return { init, add, rename, rankOf, top, count, exportCsv, push };
})();
