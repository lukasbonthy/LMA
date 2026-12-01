const clips = new Set([
  'take-the-next-step', 'make-useful-work', 'bring-honest-words',
  'start-with-one-action', 'plan-paycheck', 'read-the-whole-thought',
]);

function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'private, no-store', 'vary': 'Cookie' },
  });
}

function selectCounts(db, actor, slug) {
  return db.prepare(`SELECT
    (SELECT COUNT(*) FROM wisdom_likes WHERE clip = ?1) AS likes,
    (SELECT COUNT(*) FROM wisdom_views WHERE clip = ?1) AS views,
    EXISTS(SELECT 1 FROM wisdom_likes WHERE clip = ?1 AND actor = ?2) AS liked`).bind(slug, actor);
}

function asCounts(result) {
  const row = result.results[0];
  return { likes: row.likes, views: row.views, liked: Boolean(row.liked) };
}

async function wisdom(request, env, url) {
  const actor = request.headers.get('oai-authenticated-user-id') || '';
  if (url.pathname === '/api/wisdom/stats' && request.method === 'GET') {
    const ids = [...clips];
    const rows = await env.DB.batch(ids.map(id => selectCounts(env.DB, actor, id)));
    return json({ clips: Object.fromEntries(ids.map((id, i) => [id, asCounts(rows[i])])) });
  }

  const route = /^\/api\/wisdom\/([a-z-]+)\/(like|view)$/.exec(url.pathname);
  if (!route || !clips.has(route[1])) return json({ error: 'Unknown clip' }, 404);
  const [, slug, action] = route;
  if (request.method !== (action === 'like' ? 'PUT' : 'POST')) return json({ error: 'Method unavailable' }, 405);
  if (!actor) return json({ error: 'Sign in to record activity' }, 401);
  if (request.headers.get('sec-fetch-site') === 'cross-site' ||
      (request.headers.has('origin') && request.headers.get('origin') !== url.origin))
    return json({ error: 'Use this site to record activity' }, 403);
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    return json({ error: 'JSON required' }, 415);
  const raw = await request.text();
  if (raw.length > 512) return json({ error: 'Invalid activity' }, 400);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: 'Invalid activity' }, 400); }
  let change;
  if (action === 'like') {
    if (typeof body?.liked !== 'boolean') return json({ error: 'Invalid like' }, 400);
    change = env.DB.prepare(body.liked
      ? 'INSERT OR IGNORE INTO wisdom_likes (clip, actor) VALUES (?, ?)'
      : 'DELETE FROM wisdom_likes WHERE clip = ? AND actor = ?').bind(slug, actor);
  } else {
    if (typeof body?.playId !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(body.playId))
      return json({ error: 'Invalid playback identifier' }, 400);
    change = env.DB.prepare('INSERT OR IGNORE INTO wisdom_views (clip, actor, play_id) VALUES (?, ?, ?)').bind(slug, actor, body.playId);
  }
  const [, state] = await env.DB.batch([change, selectCounts(env.DB, actor, slug)]);
  return json(asCounts(state));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/wisdom/')) {
      try { return await wisdom(request, env, url); }
      catch { return json({ error: 'Activity is temporarily unavailable' }, 503); }
    }
    if ((url.pathname === '/' || url.pathname === '/index.html') && ['GET', 'HEAD'].includes(request.method)) {
      return new Response(request.method === 'HEAD' ? null : ACADEMY_SHELL, {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
      });
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Page not found', { status: 404 });
  },
};
