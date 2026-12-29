const names=['Jack Howard','Hollie Rochon','Jazmin Rochon','Romeo Rochon','Logan Schiller','Josie Schiller','Jocelyn Rochon']
// Keep the existing guest indexes and accept the old full names during rollout.
const guestNames = names.map(name => name.toLowerCase())
const firstNames = guestNames.map(name => name.split(' ')[0])
function identify(input) {
  if (typeof input !== 'string') return -1
  const normalized = input.trim().toLowerCase()
  const first = firstNames.indexOf(normalized)
  return first < 0 ? guestNames.indexOf(normalized) : first
}

const pages = 'https://mr-spiky-slide.github.io'
const snapshot = 'SELECT guest, slot, cooking, revision FROM signups'

// Insert only on the first edit. Later edits require the last observed revision.
// Keep cancellations so delayed writes cannot accidentally recreate a signup.
const update = `
  INSERT INTO signups (guest, slot, cooking, revision)
  SELECT ?1, ?2, ?3, 1
  WHERE NOT EXISTS (SELECT 1 FROM meal_plans WHERE slot = ?2 AND mode != 'cook')
  AND (?4 = 0 OR EXISTS (
    SELECT 1 FROM signups WHERE guest = ?1 AND slot = ?2 AND revision = ?4
  ))
  ON CONFLICT (guest, slot) DO UPDATE SET
    cooking = excluded.cooking, revision = signups.revision + 1
  WHERE signups.revision = ?4`

// A single mode per slot makes the two alternatives mutually exclusive.
const changePlan = `
  INSERT INTO meal_plans (slot, mode, revision)
  SELECT ?1, ?2, 1
  WHERE ?3 = 0 OR EXISTS (
    SELECT 1 FROM meal_plans WHERE slot = ?1 AND revision = ?3
  )
  ON CONFLICT (slot) DO UPDATE SET
    mode = excluded.mode, revision = meal_plans.revision + 1
  WHERE meal_plans.revision = ?3`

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
    const guest = identify(body?.name)
    if (!env.TRIP_PIN || typeof body?.pin !== 'string' || body.pin !== env.TRIP_PIN || guest < 0) return reply(403)
    try {
      const reads = [env.DB.prepare(snapshot), env.DB.prepare('SELECT slot, mode, revision FROM meal_plans')]
      const {action, slot, cooking, revision, mode} = body
      let change
      if (action !== 'read') {
        if (!Number.isInteger(slot) || slot < 0 || slot >= 12 ||
            !Number.isSafeInteger(revision) || revision < 0) return reply(400)
        if (action === 'set' && typeof cooking === 'boolean') {
          change = env.DB.prepare(update).bind(guest, slot, Number(cooking), revision)
        } else if (action === 'plan' && ['cook','out','own'].includes(mode)) {
          change = env.DB.prepare(changePlan).bind(slot, mode, revision)
        } else return reply(400)
      }
      const results = await env.DB.batch(change ? [change, ...reads] : reads)
      const conflict = change && results.shift().meta.changes !== 1
      return reply(conflict ? 409 : 200, {guest, rows: results[0].results, plans: results[1].results})
    } catch {
      return reply(503)
    }
  }
}
