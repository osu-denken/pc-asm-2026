// ランキング同期用 Worker（Cloudflare D1）
//   POST /records  記録の配列を受け取り、id で上書き保存する（名前の変更も反映）
//   GET  /records?limit=10  タイム順の上位を返す
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};
const json = (body, status = 200) => Response.json(body, { status, headers: cors });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (url.pathname !== '/records') return json({ error: 'not found' }, 404);

    if (req.method === 'GET') {
      const limit = Math.min(Number(url.searchParams.get('limit')) || 10, 100);
      const { results } = await env.DB.prepare('SELECT id, time, name, parts, at FROM records ORDER BY time LIMIT ?').bind(limit).all();
      return json(results);
    }

    if (req.method === 'POST') {
      // TOKEN 未設定のまま公開しても書き込めないようにする
      if (!env.TOKEN || req.headers.get('Authorization') !== `Bearer ${env.TOKEN}`) return json({ error: 'unauthorized' }, 401);
      const records = await req.json();
      if (!Array.isArray(records)) return json({ error: 'bad request' }, 400);
      const stmt = env.DB.prepare(
        `INSERT INTO records (id, time, name, parts, at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name`);
      await env.DB.batch(records.slice(0, 500).map(r =>
        stmt.bind(String(r.id), Number(r.time), String(r.name ?? '').slice(0, 32), [].concat(r.parts ?? []).join(' '), String(r.at))));
      return json({ ok: true, count: records.length });
    }

    return json({ error: 'method not allowed' }, 405);
  },
};
