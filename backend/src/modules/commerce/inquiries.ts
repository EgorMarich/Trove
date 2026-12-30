import { databaseEnabled, query } from '../../infrastructure/database/client'
import { providerById } from '../providers'

export const accepting = () => databaseEnabled && process.env.TOUR_INQUIRIES_ENABLED === 'true'
export const consentVersion = 'selection-v1'

export function parseInquiry(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const { offerId, name, channel, contact, note = '', consent } = value as Record<string, unknown>
  if (consent !== consentVersion || typeof offerId !== 'string' || !/^[^\s\x00-\x1f\x7f]{1,256}$/.test(offerId)
    || typeof name !== 'string' || !name.trim() || name.length > 80 || /[\x00-\x1f]/.test(name)
    || typeof note !== 'string' || note.length > 500 || note.includes('\0')
    || typeof contact !== 'string' || contact.length > 40) return null
  let normalized: string
  if (channel === 'phone') {
    normalized = contact.replace(/[ ()-]/g, '').replace(/^8(\d{10})$/, '+7$1').replace(/^7(\d{10})$/, '+7$1')
    if (!/^\+[1-9]\d{7,14}$/.test(normalized)) return null
  } else if (channel === 'telegram') {
    normalized = contact.trim().replace(/^@/, '').toLowerCase()
    if (!/^[a-z][a-z0-9_]{4,31}$/.test(normalized)) return null
  } else return null
  return { offerId, name: name.trim(), channel, contact: normalized, note: note.trim() }
}

export async function submitInquiry(input: NonNullable<ReturnType<typeof parseInquiry>>) {
  const offer = await providerById('sletat')?.getOffer(input.offerId)
  if (!offer || offer.id !== input.offerId || offer.inventory !== 'package') return null
  const { title, hotel, destination, departure, departureDate, duration, adults, children, currency, meal, operator } = offer
  const snapshot = { title, hotel, destination, departure, departureDate, duration, adults, children, currency, meal, operator,
    price: offer.fullPrice || offer.price }
  // Concurrent retries return the same reference without overwriting an operator's work.
  const result = await query<{id:string}>(`
    INSERT INTO tour_inquiries(offer_id,snapshot,customer_name,channel,contact,note,consent_version)
    VALUES ($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT (offer_id,channel,contact) WHERE state <> 'closed'
    DO UPDATE SET offer_id=EXCLUDED.offer_id RETURNING id`,
    [input.offerId, snapshot, input.name, input.channel, input.contact, input.note, consentVersion])
  return result.rows[0]
}

export async function inquiryQueue(before: string | null) {
  const result = await query(`SELECT id, offer_id, snapshot, customer_name, channel, contact, note, state, created_at
    FROM tour_inquiries WHERE state <> 'closed' AND ($1::bigint IS NULL OR id < $1)
    ORDER BY id DESC LIMIT 51`, [before])
  return { items: result.rows.slice(0,50), more: result.rows.length > 50 }
}

export async function advanceInquiry(id: string, state: 'working' | 'closed') {
  const result = await query(`UPDATE tour_inquiries SET state=$2, updated_at=now()
    WHERE id=$1 AND state=$3 RETURNING id`, [id,state,state === 'working' ? 'new' : 'working'])
  return !!result.rowCount
}

