import { randomUUID } from 'node:crypto'
import { databaseEnabled, query } from '../../infrastructure/database/client'
import { providerById } from '../providers'
import { affiliateUrl, configuredPartners, commerceMode, parseClick, parseSale } from './model'

export function listCommercePartners() {
  return databaseEnabled ? configuredPartners(process.env).map(({ id, name }) => ({ id, name })) : []
}

export async function createCommerceClick(input: NonNullable<ReturnType<typeof parseClick>>) {
  if (!databaseEnabled) throw new Error('COMMERCE_UNAVAILABLE')
  const partner = configuredPartners(process.env).find(item => item.id === input.partnerId)
  if (!partner) throw new Error('PARTNER_UNAVAILABLE')
  const provider = providerById('sletat')
  const offer = await provider?.getOffer(input.offerId)
  if (!provider || !offer || offer.id !== input.offerId || commerceMode(provider.id, provider.capabilities, offer.inventory).mode !== 'partner-search') {
    throw new Error('OFFER_UNAVAILABLE')
  }
  const clickId = 'trv_' + randomUUID().replace(/-/g, '')
  const url = affiliateUrl(partner.link, clickId)
  const { source, medium, campaign, content } = input.attribution
  await query(
    `INSERT INTO commerce_clicks (id, partner_id, offer_source, offer_id, source, medium, campaign, content)
     VALUES ($1,$2,'sletat',$3,$4,$5,$6,$7)`,
    [clickId, partner.id, offer.id, source, medium, campaign, content],
  )
  return { clickId, url, mode: 'partner-search' as const }
}

// Only administrators can record an order verified in the partner's own report.
// No webhook, no fabricated sale from a redirect, no reassignment of an order.
export async function recordCommerceSale(input: NonNullable<ReturnType<typeof parseSale>>) {
  const result = await query(
    `INSERT INTO commerce_sales (partner_id, order_id, click_id, status, currency, commission)
     SELECT $1,$2,id,$4,$5,$6 FROM commerce_clicks WHERE id=$3 AND partner_id=$1
     ON CONFLICT (partner_id, order_id) DO UPDATE SET
       status=EXCLUDED.status, currency=EXCLUDED.currency, commission=EXCLUDED.commission, reported_at=now()
     WHERE commerce_sales.click_id=EXCLUDED.click_id
     RETURNING order_id`,
    [input.partnerId, input.orderId, input.clickId, input.status, input.currency, input.commission],
  )
  if (!result.rowCount) throw new Error('SALE_ATTRIBUTION_CONFLICT')
}

export async function commerceReport(days: 7 | 30 | 90) {
  const cohort = `created_at >= now() - ($1::int * interval '1 day')`
  const [clicks, sales, recent] = await Promise.all([
    query(`SELECT partner_id, source, campaign, count(*)::int AS clicks
           FROM commerce_clicks WHERE ${cohort} GROUP BY partner_id,source,campaign
           ORDER BY clicks DESC,partner_id,source,campaign`, [days]),
    query(`SELECT c.partner_id, c.source, c.campaign, s.status, s.currency, count(*)::int AS orders,
           sum(s.commission)::text AS commission
           FROM commerce_sales s JOIN commerce_clicks c ON c.id=s.click_id AND c.partner_id=s.partner_id
           WHERE c.${cohort} GROUP BY c.partner_id,c.source,c.campaign,s.status,s.currency
           ORDER BY c.partner_id,c.source,c.campaign,s.status,s.currency`, [days]),
    query(`SELECT id, partner_id, source, campaign, created_at FROM commerce_clicks
           WHERE ${cohort} ORDER BY created_at DESC LIMIT 50`, [days]),
  ])
  return { days, clicks: clicks.rows, sales: sales.rows, recent: recent.rows, partners: listCommercePartners() }
}
