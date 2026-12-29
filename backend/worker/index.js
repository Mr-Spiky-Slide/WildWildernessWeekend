const names=['Jack Howard','Hollie Rochon','Jazmin Rochon','Romeo Rochon','Logan Schiller','Josie Schiller','Jocelyn Rochon']
const pages = 'https://mr-spiky-slide.github.io'
const snapshot = 'SELECT guest, slot, cooking, revision FROM signups'

// Insert only on the first edit. Later edits require the last observed revision.
// Keep cancellations so delayed writes cannot accidentally recreate a signup.
const update = `
  INSERT INTO signups (guest, slot, cooking, revision)
  SELECT ?1, ?2, ?3, 1
  WHERE ?4 = 0 OR EXISTS (
    SELECT 1 FROM signups WHERE guest = ?1 AND slot = ?2 AND revision = ?4
  )
  ON CONFLICT (guest, slot) DO UPDATE SET
    cooking = excluded.cooking, revision = signups.revision + 1
  WHERE signups.revision = ?4`

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    if (url.pathname !== '/api/meals') {
      if (request.method === 'GET' && ['/', '/index.html', '/app.js'].includes(url.pathname)) {
        const js = url.pathname === '/app.js'
        return new Response(js ? script : html, {headers: {
          'Content-Type': (js ? 'text/javascript' : 'text/html') + '; charset=utf-8',
          'Cache-Control': 'no-cache'
        }})
      }
      return new Response('Not found', {status: 404})
    }
    if (origin && origin !== pages && origin !== url.origin)
      return new Response(null, {status: 403})

    const headers = {
      'Cache-Control': 'no-store', 'Vary': 'Origin',
      'Access-Control-Allow-Origin': origin || pages,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
    const reply = (status, result = {}) => Response.json(result, {status, headers})
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers})
    if (request.method !== 'POST') return reply(405)
    if (!/^text\/plain(;|$)/i.test(request.headers.get('Content-Type') || '')) return reply(415)
    if (Number(request.headers.get('Content-Length')) > 1024) return reply(413)
    const body = await request.json().catch(() => null)
    const guest = names.indexOf(body?.name)
    if (!env.TRIP_PIN || typeof body?.pin !== 'string' || body.pin !== env.TRIP_PIN || guest < 0) return reply(403)
    try {
      const read = env.DB.prepare(snapshot)
      if (body.action === 'read') {
        return reply(200, {guest, rows: (await read.all()).results})
      }
      const {slot, cooking, revision} = body
      if (body.action !== 'set' || !Number.isInteger(slot) || slot < 0 || slot >= 12 ||
          typeof cooking !== 'boolean' || !Number.isSafeInteger(revision) || revision < 0)
        return reply(400)
      const change = env.DB.prepare(update).bind(guest, slot, Number(cooking), revision)
      const [written, sheet] = await env.DB.batch([change, read])
      return reply(written.meta.changes === 1 ? 200 : 409, {guest, rows: sheet.results})
    } catch {
      return reply(503)
    }
  }
}
