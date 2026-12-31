import type { Series } from './deal-model'
import { query, databaseEnabled } from '../../infrastructure/database/client'
import type { Candidate } from './model'

type Quote = Pick<Candidate,'fingerprint'|'observedAt'|'amount'>
type Point = Pick<Quote,'observedAt'|'amount'>

// Accept only one unambiguous observation per fingerprint in a batch.
// Preserve the high-water mark on unchanged prices so late results cannot rewind the series.
export async function saveOfferPrices(quotes: Quote[]) {
  if (!quotes.length) return
  const rows = quotes.map(({fingerprint,observedAt,amount}) => ({fingerprint,observedAt,amount}))
  await query(`INSERT INTO offer_prices AS h (fingerprint,last_seen,last_amount,points)
    SELECT fingerprint, "observedAt"::timestamptz, amount,
      jsonb_build_array(jsonb_build_object('amount',amount,'observedAt',"observedAt"))
    FROM jsonb_to_recordset($1::jsonb) AS t(fingerprint text,"observedAt" text,amount numeric)
    ORDER BY fingerprint
    ON CONFLICT(fingerprint) DO UPDATE SET last_seen=excluded.last_seen, last_amount=excluded.last_amount,
      points=CASE WHEN h.last_amount=excluded.last_amount THEN h.points
        WHEN jsonb_array_length(h.points)=100 THEN (h.points - 0) || excluded.points
        ELSE h.points || excluded.points END
    WHERE excluded.last_seen>h.last_seen`,[JSON.stringify(rows)])
}

export async function offerPrices(item:Candidate) {
  const {rows}=await query<{points:Point[]}>('SELECT points FROM offer_prices WHERE fingerprint=$1',[item.fingerprint])
  // A cache hit can predate a background update. Compare only through the quote on screen.
  const points=(rows[0]?.points ?? []).filter(p=>Date.parse(p.observedAt)<Date.parse(item.observedAt))
  if (points.at(-1)?.amount!==item.amount) points.push({amount:item.amount,observedAt:item.observedAt})
  return {currency:item.currency,basis:item.basis,observedAt:item.observedAt,points:points.slice(-100)}
}

export async function priceSeries(keys:string[]) {
  const result=new Map<string,Series>()
  if (!databaseEnabled || !keys.length) return result
  const {rows}=await query<Series & {fingerprint:string}>(`
    SELECT fingerprint,last_amount,last_seen,points FROM offer_prices WHERE fingerprint=ANY($1::text[])
  `,[keys])
  for (const row of rows) result.set(row.fingerprint,row)
  return result
}
