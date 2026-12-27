import type { PoolClient } from 'pg'
import { databaseEnabled, query, withTransaction } from '../../infrastructure/database/client'
import { advanceFunnel, type FunnelState, type JourneyContext, type Stage } from './conversion-model'

type StoredFunnel = FunnelState & { active: boolean }

// Keep the server-side session boundary too. Older IDs cannot be revived by
// requests after the idle timeout. Per-journey locking makes repeats/concurrent
// events monotonic without counting the same browser session more than once.
async function writeStage(client: PoolClient, context: JourneyContext, stage: Stage) {
  await client.query(`INSERT INTO conversion_journeys (id,source,medium,campaign)
    VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`, [context.id, context.source, context.medium, context.campaign])
  const result = await client.query<StoredFunnel>(`SELECT searched,viewed,compared,referred,viewed_after_search,
    compared_after_search_view,referred_after_search_view,referred_after_comparison,
    updated_at >= clock_timestamp() - interval '30 minutes' AS active
    FROM conversion_journeys WHERE id=$1 FOR UPDATE`, [context.id])
  const row = result.rows[0]
  if (!row?.active) return false
  const next = advanceFunnel(row, stage)
  await client.query(`UPDATE conversion_journeys SET searched=$2,viewed=$3,compared=$4,referred=$5,
    viewed_after_search=$6,compared_after_search_view=$7,referred_after_search_view=$8,
    referred_after_comparison=$9,updated_at=clock_timestamp() WHERE id=$1`, [
    context.id, next.searched, next.viewed, next.compared, next.referred, next.viewed_after_search,
    next.compared_after_search_view, next.referred_after_search_view, next.referred_after_comparison,
  ])
  return true
}

export async function recordConversion(context: JourneyContext, stage: Exclude<Stage, 'partner'>) {
  if (!databaseEnabled) return
  await withTransaction(client => writeStage(client, context, stage))
}

export async function recordPartnerConversion(context: JourneyContext, clickId: string) {
  if (!databaseEnabled) return
  await withTransaction(async client => {
    // Insert a valid journey before referencing it; FK ensures no invented click.
    if (!await writeStage(client, context, 'partner')) return
    // A click can be linked only once. If it was attributed to another journey,
    // rollback the stage update as well.
    const linked = await client.query(`INSERT INTO conversion_journey_clicks (click_id,journey_id)
      VALUES ($1,$2) ON CONFLICT (click_id) DO UPDATE SET journey_id=EXCLUDED.journey_id
      WHERE conversion_journey_clicks.journey_id=EXCLUDED.journey_id RETURNING click_id`, [clickId, context.id])
    if (!linked.rowCount) throw new Error('CONVERSION_CLICK_CONFLICT')
  })
}

const counts = `count(*)::int AS sessions,
 count(*) FILTER (WHERE searched)::int AS searched,
 count(*) FILTER (WHERE viewed)::int AS viewed,
 count(*) FILTER (WHERE compared)::int AS compared,
 count(*) FILTER (WHERE referred)::int AS referred,
 count(*) FILTER (WHERE viewed_after_search)::int AS viewed_after_search,
 count(*) FILTER (WHERE compared_after_search_view)::int AS compared_after_search_view,
 count(*) FILTER (WHERE referred_after_search_view)::int AS referred_after_search_view,
 count(*) FILTER (WHERE referred_after_comparison)::int AS referred_after_comparison,
 count(*) FILTER (WHERE referred_after_search_view AND NOT compared_after_search_view)::int AS referred_without_comparison`
const cohort = "created_at >= now() - ($1::int * interval '1 day')"

export async function conversionReport(days: 7 | 30 | 90) {
  if (!databaseEnabled) throw new Error('CONVERSION_UNAVAILABLE')
  // Read one consistent snapshot. Every funnel denominator is a session count,
  // not raw event count, and the comparison branch is optional.
  return withTransaction(async client => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const totals = await client.query(`SELECT ${counts} FROM conversion_journeys WHERE ${cohort}`, [days])
    const channels = await client.query(`SELECT source,medium,campaign,${counts}
      FROM conversion_journeys WHERE ${cohort} GROUP BY source,medium,campaign
      ORDER BY sessions DESC,source,medium,campaign LIMIT 50`, [days])
    const daily = await client.query(`SELECT to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,${counts}
      FROM conversion_journeys WHERE ${cohort} GROUP BY 1 ORDER BY 1`, [days])
    const sales = await client.query(`SELECT s.status,s.currency,count(*)::int AS orders,sum(s.commission)::text AS commission
      FROM conversion_journeys j JOIN conversion_journey_clicks l ON l.journey_id=j.id
      JOIN commerce_sales s ON s.click_id=l.click_id WHERE j.${cohort}
      GROUP BY s.status,s.currency ORDER BY s.status,s.currency`, [days])
    // Coverage uses click creation date, independent of the session cohort above.
    const coverage = await client.query(`SELECT count(*)::int AS clicks,count(l.click_id)::int AS linked_clicks
      FROM commerce_clicks c LEFT JOIN conversion_journey_clicks l ON l.click_id=c.id WHERE c.${cohort}`, [days])
    return { days, totals: totals.rows[0], channels: channels.rows, daily: daily.rows, sales: sales.rows, coverage: coverage.rows[0] }
  })
}

// Called only by the retention job. Cascades remove analytical links, never the
// source commerce_clicks or commerce_sales records.
export async function purgeConversionJourneys() {
  if (databaseEnabled) await query("DELETE FROM conversion_journeys WHERE updated_at < now() - interval '120 days'")
}
