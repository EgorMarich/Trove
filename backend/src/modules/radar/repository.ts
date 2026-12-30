import { saveOfferPrices } from './offer-prices'
import { logger } from '../../infrastructure/observability/logger'
import { enqueueRadar } from '../telegram/radar-alerts'
import { randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { query, withTransaction } from '../../infrastructure/database/client'
import { MAX_WATCHES, planObservation, type Candidate, type CheckedPrice, type Currency, type PriceBasis, type WatchMode, type RefreshResult, type WatchStatus, type BookingReference, type RadarSnapshot } from './model'

interface WatchRow {
  id: string
  user_id: string
  fingerprint: string
  provider_id: string
  offer_id: string
  snapshot: RadarSnapshot
  mode: WatchMode
  reference: BookingReference | null
  currency: Currency
  basis: PriceBasis
  initial_price: string
  last_price: string
  alert_anchor: string
  threshold: number
  status: WatchStatus
  departure_on: Date | string
  last_observed_at: Date
  refresh_result: string | null
  last_checked_at: Date | null
  next_check_at: Date | null
  lease_token: string | null
  created_at: Date
}
interface PointRow {
  id: string
  watch_id: string
  amount: string
  observed_at: Date
  alert_from: string | null
  read_at: Date | null
}
export class WatchLimitError extends Error {}

const iso = (value: Date | string) => new Date(value).toISOString()
const view = (row: WatchRow) => ({
  id: row.id, providerId: row.provider_id, offerId: row.offer_id, snapshot: row.snapshot, mode: row.mode,
  currency: row.currency, basis: row.basis, initialPrice: Number(row.initial_price), lastPrice: Number(row.last_price),
  threshold: row.threshold, status: row.snapshot.departureDate <= new Date().toISOString().slice(0, 10) ? 'expired' as const : row.status,
  refreshResult: row.refresh_result,
  lastObservedAt: iso(row.last_observed_at), lastCheckedAt: row.last_checked_at ? iso(row.last_checked_at) : null,
  createdAt: iso(row.created_at),
})
const pointView = (row: PointRow) => ({
  id: row.id, watchId: row.watch_id, amount: Number(row.amount), observedAt: iso(row.observed_at),
  alertFrom: row.alert_from === null ? null : Number(row.alert_from), readAt: row.read_at ? iso(row.read_at) : null,
})

export async function createWatch(userId: string, item: Candidate, threshold: number) {
  return withTransaction(async client => {
    // Serialize creation per account, including concurrent requests, to enforce the limit.
    const owner = await client.query('SELECT id FROM users WHERE id=$1 AND status=\'active\' FOR UPDATE', [userId])
    if (!owner.rowCount) throw new Error('RADAR_USER_UNAVAILABLE')
    const existing = await client.query<WatchRow>('SELECT * FROM radar_watches WHERE user_id=$1 AND fingerprint=$2', [userId, item.fingerprint])
    if (existing.rows[0]) return { item: view(existing.rows[0]), created: false }
    const count = await client.query<{ count: string }>('SELECT count(*) AS count FROM radar_watches WHERE user_id=$1', [userId])
    if (Number(count.rows[0]?.count) >= MAX_WATCHES) throw new WatchLimitError()
    const id = randomUUID()
    const result = await client.query<WatchRow>(`
      INSERT INTO radar_watches(id,user_id,fingerprint,provider_id,offer_id,snapshot,mode,reference,currency,basis,
        initial_price,last_price,alert_anchor,threshold,departure_on,last_observed_at,next_check_at)
      VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8::jsonb,$9,$10,$11,$11,$11,$12,$13::date,$14::timestamptz,
        CASE WHEN $7='scheduled' THEN now()+interval '6 hours' ELSE NULL END)
      RETURNING *
    `, [id, userId, item.fingerprint, item.providerId, item.offerId, JSON.stringify(item.snapshot), item.mode, item.reference ? JSON.stringify(item.reference) : null,
      item.currency, item.basis, item.amount, threshold, item.snapshot.departureDate, item.observedAt])
    await client.query('INSERT INTO radar_price_points(watch_id,amount,observed_at) VALUES($1,$2,$3)', [id, item.amount, item.observedAt])
    return { item: view(result.rows[0]!), created: true }
  })
}

export async function listWatches(userId: string) {
  const { rows } = await query<WatchRow>('SELECT * FROM radar_watches WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2', [userId, MAX_WATCHES])
  const ids = rows.map(row => row.id)
  if (!ids.length) return { items: [], alerts: [], unread: 0 }
  const [points, alerts, unread] = await Promise.all([
    query<PointRow>(`SELECT id,watch_id,amount,observed_at,alert_from,read_at FROM (
      SELECT p.*,row_number() OVER(PARTITION BY watch_id ORDER BY observed_at DESC,id DESC) AS rn
      FROM radar_price_points p WHERE watch_id=ANY($1::text[])
    ) series WHERE rn<=100 ORDER BY observed_at ASC,id ASC`, [ids]),
    query<PointRow>('SELECT * FROM radar_price_points WHERE watch_id=ANY($1::text[]) AND alert_from IS NOT NULL ORDER BY observed_at DESC,id DESC LIMIT 20', [ids]),
    query<{ count: string }>('SELECT count(*) AS count FROM radar_price_points WHERE watch_id=ANY($1::text[]) AND alert_from IS NOT NULL AND read_at IS NULL', [ids]),
  ])
  return {
    items: rows.map(row => ({ ...view(row), history: points.rows.filter(point => point.watch_id === row.id).map(pointView) })),
    alerts: alerts.rows.map(pointView), unread: Number(unread.rows[0]?.count || 0),
  }
}
export async function deleteWatch(userId: string, id: string) {
  const result = await query('DELETE FROM radar_watches WHERE user_id=$1 AND id=$2', [userId, id])
  return Boolean(result.rowCount)
}
export async function readAlerts(userId: string) {
  await query(`
    UPDATE radar_price_points p SET read_at=now()
    FROM radar_watches w
    WHERE p.watch_id=w.id AND w.user_id=$1 AND p.alert_from IS NOT NULL AND p.read_at IS NULL
  `, [userId])
}

async function recordPrice(client: PoolClient, row: WatchRow, amount: number, at: string, scheduled: boolean) {
  const anchor = Number(row.alert_anchor)
  const plan = planObservation(Number(row.last_price), anchor, row.threshold, row.last_observed_at, amount, at)
  if (!plan) {
    if (scheduled) await client.query('UPDATE radar_watches SET lease_token=NULL,last_checked_at=now() WHERE id=$1', [row.id])
    return
  }
  if (plan.changed) {
    const point = await client.query('INSERT INTO radar_price_points(watch_id,amount,observed_at,alert_from) VALUES($1,$2,$3,$4) ON CONFLICT(watch_id,observed_at) DO NOTHING RETURNING id',
      [row.id, amount, at, plan.alert ? anchor : null])
    if (plan.alert && point.rowCount) await enqueueRadar(client,point.rows[0].id)
    // Retain the latest 100 changed observations. Initial price is stored on the watch.
    await client.query(`DELETE FROM radar_price_points WHERE watch_id=$1 AND id IN (
      SELECT id FROM radar_price_points WHERE watch_id=$1 ORDER BY observed_at DESC,id DESC OFFSET 100
    )`, [row.id])
  }
  await client.query(`UPDATE radar_watches SET last_price=$2,last_observed_at=$3,status='tracking',
    alert_anchor=$4, refresh_result=NULL,
    lease_token=CASE WHEN $5 THEN NULL ELSE lease_token END,
    last_checked_at=CASE WHEN $5 THEN now() ELSE last_checked_at END WHERE id=$1`,
    [row.id, amount, at, plan.nextAnchor, scheduled])
}

export async function recordObserved(items: Candidate[]) {
  if (!items.length) return
  const byKey = new Map<string, Candidate>()
  const ambiguous = new Set<string>()
  for (const item of items) {
    const existing = byKey.get(item.fingerprint)
    if (existing && existing.amount !== item.amount) ambiguous.add(item.fingerprint)
    if (!existing || Date.parse(item.observedAt) > Date.parse(existing.observedAt)) byKey.set(item.fingerprint, item)
  }
  for (const key of ambiguous) byKey.delete(key)
  const keys = [...byKey.keys()]
  if (!keys.length) return
  // The optional public series must never block private alert delivery on a storage error.
  await saveOfferPrices([...byKey.values()].filter(item=>item.providerId==='sletat'))
    .catch(()=>logger.error('offer price history unavailable', {}))
  const matches = await query<{id: string; fingerprint: string}>(`
    SELECT w.id,w.fingerprint FROM radar_watches w JOIN users u ON u.id=w.user_id AND u.status='active'
    WHERE w.mode='observed' AND w.fingerprint=ANY($1::text[])
      AND w.departure_on > (now() AT TIME ZONE 'UTC')::date
  `, [keys])
  for (const match of matches.rows) {
    const item = byKey.get(match.fingerprint)
    if (!item) continue
    await withTransaction(async client => {
      const { rows } = await client.query<WatchRow>(`
        SELECT * FROM radar_watches WHERE id=$1 AND mode='observed' AND fingerprint=$2
          AND departure_on > (now() AT TIME ZONE 'UTC')::date FOR UPDATE
      `, [match.id, match.fingerprint])
      if (rows[0]) await recordPrice(client, rows[0], item.amount, item.observedAt, false)
    })
  }
}

// Lease due watches before calling a provider. SKIP LOCKED makes parallel workers safe.
export async function claimDue() {
  const token = randomUUID()
  const { rows } = await query<WatchRow>(`
    WITH due AS (
      SELECT w.id FROM radar_watches w JOIN users u ON u.id=w.user_id AND u.status='active'
      WHERE w.mode='scheduled' AND w.status<>'expired' AND w.next_check_at<=now()
        AND w.departure_on > (now() AT TIME ZONE 'UTC')::date
      ORDER BY w.next_check_at LIMIT 8 FOR UPDATE OF w SKIP LOCKED
    )
    UPDATE radar_watches w SET lease_token=$1,next_check_at=now()+interval '6 hours'
    FROM due WHERE w.id=due.id RETURNING w.*
  `, [token])
  return rows.map(row => ({ id: row.id, fingerprint: row.fingerprint, reference: row.reference, token }))
}
export async function finishCheck(id: string, token: string, result: CheckedPrice, at: string) {
  await withTransaction(async client => {
    const { rows } = await client.query<WatchRow>(`
      SELECT * FROM radar_watches WHERE id=$1 AND lease_token=$2 AND mode='scheduled'
        AND departure_on > (now() AT TIME ZONE 'UTC')::date FOR UPDATE
    `, [id, token])
    const row = rows[0]
    if (!row) return
    if (result.status === 'tracking') await recordPrice(client, row, result.amount, at, true)
    else await client.query('UPDATE radar_watches SET status=$2,last_checked_at=now(),lease_token=NULL WHERE id=$1', [id, result.status])
  })
}

// Reserve one search across all app replicas. Commit before calling Sletat.
// last_observed_at also delays work when foreground searches supplied a recent quote.
export async function claimPackageSearch() {
  return withTransaction(async client => {
    const gate = await client.query(`SELECT singleton FROM radar_sletat_gate
      WHERE available_at<=now() FOR UPDATE SKIP LOCKED`)
    if (!gate.rowCount) return null
    const token = randomUUID()
    const { rows } = await client.query<WatchRow>(`
      WITH due AS (
        SELECT w.id, GREATEST(w.next_check_at,w.last_observed_at + interval '6 hours') AS due_at,
          jsonb_build_array(w.snapshot->'departure',w.snapshot->'destination',w.departure_on,
            w.snapshot->'duration',w.snapshot->'adults',w.snapshot->'hotelId') AS criteria
        FROM radar_watches w JOIN users u ON u.id=w.user_id AND u.status='active'
        WHERE w.provider_id='sletat' AND w.mode='observed' AND w.status<>'expired'
          AND w.currency='RUB' AND w.departure_on > (now() AT TIME ZONE 'UTC')::date
          AND w.last_observed_at <= now()-interval '6 hours'
          AND (w.next_check_at IS NULL OR w.next_check_at<=now())
      )
      UPDATE radar_watches w SET lease_token=$1,next_check_at=now()+interval '6 hours'
        FROM due WHERE w.id=due.id AND due.criteria=(SELECT criteria FROM due ORDER BY due_at,id LIMIT 1)
        RETURNING w.*`, [token])
    if (!rows.length) return null
    await client.query("UPDATE radar_sletat_gate SET last_smart=false, available_at=now()+interval '15 minutes'")
    return { token, snapshot:rows[0].snapshot }
  })
}

export async function finishPackageSearch(token:string, at:string, prices:Map<string,number|null>, failure?:'partial'|'error') {
  const observations=new Map<string,number>()
  const summary=await withTransaction(async client => {
    const { rows } = await client.query<WatchRow>(`
      SELECT w.* FROM radar_watches w JOIN users u ON u.id=w.user_id AND u.status='active'
      WHERE w.lease_token=$1 AND w.provider_id='sletat' AND w.mode='observed'
        AND w.status<>'expired' AND w.departure_on > (now() AT TIME ZONE 'UTC')::date
      ORDER BY w.id FOR UPDATE OF w`,[token])
    let matched = 0
    for (const row of rows) {
      // The visitor may have received a fresher price while we waited for operators.
      if (row.last_observed_at.getTime() >= Date.parse(at)) {
        await client.query('UPDATE radar_watches SET lease_token=NULL WHERE id=$1',[row.id])
        continue
      }
      const amount = prices.get(row.fingerprint)
      const result:RefreshResult = failure ?? (amount === null ? 'ambiguous' : amount === undefined ? 'missing' : 'matched')
      if (result === 'matched' && typeof amount === 'number') {
        await recordPrice(client,row,amount,at,false)
        observations.set(row.fingerprint,amount)
        matched++
      }
      await client.query(`UPDATE radar_watches SET refresh_result=$2, last_checked_at=now(), lease_token=NULL
        WHERE id=$1`,[row.id,result])
    }
    return { checked:rows.length, matched, failure }
  })
  await saveOfferPrices([...observations].map(([fingerprint,amount])=>({fingerprint,amount,observedAt:at})))
    .catch(()=>logger.error('background offer price history unavailable', {}))
  return summary
}
