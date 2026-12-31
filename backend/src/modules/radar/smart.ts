import { priceSeries, saveOfferPrices } from './offer-prices'
import { priceSignal } from './deal-model'
import { enqueueSmart } from './smart-alerts'
import {randomUUID} from 'node:crypto'
import {databaseEnabled,query,withTransaction} from '../../infrastructure/database/client'
import {providerById} from '../providers'
import {SletatProvider} from '../providers/sletat/provider'
import {bestMatches,today,type Criteria} from './smart-model'

export function smartEnabled() {
  const provider=providerById('sletat')
  return databaseEnabled && process.env.RADAR_SMART_ENABLED==='true' && provider instanceof SletatProvider && provider.enabled
}

export function subscribe(user:string, criteria:Criteria) {
  return withTransaction(async db=>{
    await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user])
    const own=await db.query('SELECT id,criteria=$2::jsonb AS duplicate FROM smart_searches WHERE user_id=$1',[user,criteria])
    const duplicate=own.rows.find(r=>r.duplicate)
    if (duplicate) return {id:duplicate.id,created:false}
    if (own.rows.length >= 5) return null
    const id=randomUUID()
    await db.query('INSERT INTO smart_searches(id,user_id,criteria) VALUES($1,$2,$3)',[id,user,criteria])
    await db.query('INSERT INTO smart_jobs(search_id,country) SELECT $1,unnest($2::text[])',[id,criteria.countries])
    return {id,created:true}
  })
}

export async function smartList(user:string) {
  const {rows}=await query(`SELECT s.id,s.criteria,s.criteria->>'to' <= $2 AS expired,
    (SELECT json_agg(json_build_object('country',country,'checked',checked_at,'result',result) ORDER BY country)
      FROM smart_jobs WHERE search_id=s.id) jobs,
    COALESCE((SELECT json_agg(m) FROM (SELECT fingerprint AS id,offer,found_at,read_at IS NULL AS unread FROM smart_hits
      WHERE search_id=s.id AND offer->>'date'>$2 ORDER BY read_at IS NULL DESC,found_at DESC, (offer->>'amount')::numeric LIMIT 9) m),'[]') hits
    FROM smart_searches s WHERE s.user_id=$1 ORDER BY s.created_at DESC`,[user,today()])
  return {items:rows,enabled:smartEnabled()}
}

export async function smartUnread(user:string) {
  const result=await query(`SELECT count(*)::int AS n FROM smart_hits h JOIN smart_searches s ON h.search_id=s.id
    WHERE s.user_id=$1 AND h.read_at IS NULL AND h.offer->>'date'>$2`,[user,today()])
  return result.rows[0].n as number
}

export async function updateSmart(user:string,id:string,remove:boolean) {
  if (remove) return query('DELETE FROM smart_searches WHERE user_id=$1 AND id=$2',[user,id])
  return query(`UPDATE smart_hits h SET read_at=now() FROM smart_searches s
    WHERE s.id=h.search_id AND s.user_id=$1 AND s.id=$2 AND h.read_at IS NULL`,[user,id])
}

// Group the same destination even when subscribers picked different additional countries.
async function claimSmart() {
  return withTransaction(async db=>{
    const gate=await db.query('SELECT singleton FROM radar_sletat_gate WHERE available_at<=now() FOR UPDATE SKIP LOCKED')
    if (!gate.rowCount) return
    const token=randomUUID()
    const {rows}=await db.query<{criteria:Criteria;country:string}>(`
      WITH due AS (
        SELECT j.search_id,j.country,j.due_at,s.criteria FROM smart_jobs j
        JOIN smart_searches s ON s.id=j.search_id JOIN users u ON u.id=s.user_id
        WHERE u.status='active' AND j.due_at<=now() AND s.criteria->>'to'>$1
      ), first_job AS (SELECT * FROM due ORDER BY due_at,search_id,country LIMIT 1)
      UPDATE smart_jobs j SET token=$2,due_at=now()+interval '6 hours'
      FROM due d,first_job f WHERE j.search_id=d.search_id AND j.country=d.country
        AND d.country=f.country AND d.criteria-'countries'=f.criteria-'countries'
      RETURNING d.criteria,d.country`,[today(),token])
    if (!rows.length) return
    await db.query("UPDATE radar_sletat_gate SET last_smart=true, available_at=now()+interval '15 minutes'")
    return {...rows[0],token}
  })
}

export async function refreshSmart(provider:Pick<SletatProvider,'smartSearch'>) {
  const job=await claimSmart()
  if (!job) return
  const {criteria,token,country}=job
  let matches:ReturnType<typeof bestMatches>=[]
  let result='error'
  try {
    const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10)
    const response=await provider.smartSearch({
      destination:country, departure:criteria.departure, guests:criteria.adults,
      dateFrom:criteria.from<tomorrow ? tomorrow : criteria.from, dateTo:criteria.to,
      priceTo:criteria.budget, page:1,
    },criteria.min,criteria.max)
    if (response.partial) result='partial'
    else {
      matches=bestMatches(response.items,criteria,country)
      result=matches.length?'found':'empty'
    }
  } catch { result='error' }

  const quotes=matches.map(m=>({fingerprint:m.fingerprint,amount:m.offer.amount,observedAt:m.observedAt}))
  if (quotes.length) await saveOfferPrices(quotes)
  const series=await priceSeries(quotes.map(q=>q.fingerprint))
  const valid=matches.filter(m=>{
    const row=series.get(m.fingerprint)
    return !row || row.last_seen.getTime()<Date.parse(m.observedAt) || Number(row.last_amount)===m.offer.amount
  })
  if (matches.length && !valid.length) result='partial'
  return withTransaction(async db=>{
    const jobs=await db.query(`UPDATE smart_jobs j SET token=NULL,result=$2,checked_at=now()
      FROM smart_searches s JOIN users u ON s.user_id=u.id AND u.status='active'
      WHERE j.token=$1 AND j.search_id=s.id RETURNING j.search_id`,[token,result])
    for (const match of valid) {
      const signal=priceSignal({amount:match.offer.amount,observedAt:match.observedAt},series.get(match.fingerprint)?.points ?? [])
      await db.query(`INSERT INTO smart_hits(search_id,fingerprint,offer,first_batch)
        SELECT unnest($1::uuid[]),$2,$3::jsonb,$4
        ON CONFLICT(search_id,fingerprint) DO UPDATE SET offer=EXCLUDED.offer,found_at=now()`,
        [jobs.rows.map(j=>j.search_id),match.fingerprint,{...match.offer,...signal},token])
    }
    if (valid.length) await enqueueSmart(db,token)
    return {result,subscriptions:jobs.rowCount,matches:valid.length}
  })
}

export async function runSmartSearch() {
  const provider=providerById('sletat')
  if (smartEnabled() && provider instanceof SletatProvider) return refreshSmart(provider)
}

export async function preferSmart() {
  return (await query('SELECT last_smart FROM radar_sletat_gate')).rows[0]?.last_smart===false
}
