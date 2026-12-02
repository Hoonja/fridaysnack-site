// POST /api/checkup — anonymous score tally for /ai-checkup/.
// Body: { answers: [15 ints 0..3], join: bool }. With join, the answers bump counters and are
// then dropped: only counts are stored (no answers rows, names, IPs or browser data).
// Always answers with the current tally so the result sheet can show "where you stand".
// Env (added by the Upstash Redis integration): KV_REST_API_URL + KV_REST_API_TOKEN, or
// UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN. Without them the endpoint answers 503.

const KEY = 'ac:v1';
const QUESTIONS = 15;
const AREAS = 5;                 // 3 questions per area, in order
const LIMIT = 8;                 // joins per IP per window (best effort, per instance)
const WINDOW_MS = 10 * 60 * 1000;
const hits = new Map();

// One round trip, one command: bump the given fields, then return the whole hash.
const SCRIPT = "for i=1,#ARGV do redis.call('HINCRBY', KEYS[1], ARGV[i], 1) end " +
  "return redis.call('HGETALL', KEYS[1])";

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > LIMIT;
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function validAnswers(a) {
  return Array.isArray(a) && a.length === QUESTIONS &&
    a.every((v) => Number.isInteger(v) && v >= 0 && v <= 3);
}

function fieldsFor(a) {
  const f = ['n', 't:' + a.reduce((x, y) => x + y, 0)];
  for (let i = 0; i < AREAS; i++) f.push('a' + i + ':' + (a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2]));
  a.forEach((v, i) => f.push('q' + i + ':' + v));
  return f;
}

function shape(flat) {
  const h = {};
  for (let i = 0; i + 1 < flat.length; i += 2) h[flat[i]] = Number(flat[i + 1]) || 0;
  const get = (k) => h[k] || 0;
  return {
    n: get('n'),
    total: Array.from({ length: 46 }, (_, s) => get('t:' + s)),
    area: Array.from({ length: AREAS }, (_, i) => Array.from({ length: 10 }, (_, s) => get('a' + i + ':' + s))),
    q: Array.from({ length: QUESTIONS }, (_, i) => Array.from({ length: 4 }, (_, v) => get('q' + i + ':' + v))),
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { error: 'method' });
  }
  const origin = req.headers.origin;
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch (e) { /* bad origin */ }
    if (host !== req.headers.host) return send(res, 403, { error: 'origin' });
  }

  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return send(res, 503, { error: 'not_configured' });

  const b = typeof req.body === 'object' && req.body ? req.body : {};
  let join = b.join === true;
  if (join && !validAnswers(b.answers)) return send(res, 400, { error: 'answers' });
  if (join) {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    if (limited(ip)) join = false; // too many: still show stats, just don't count
  }

  const args = join ? fieldsFor(b.answers) : [];
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(['EVAL', SCRIPT, '1', KEY, ...args]),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !Array.isArray(data.result)) return send(res, 502, { error: 'store' });
    return send(res, 200, { ok: true, counted: join, stats: shape(data.result) });
  } catch (e) {
    return send(res, 502, { error: 'store' });
  }
};
