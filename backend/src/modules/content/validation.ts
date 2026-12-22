const status = ['draft', 'published', 'archived']
const locales = ['ru','en','es','kk']
const blockTypes = ['promotion','hero','text','image','tours','guides','destinations']
const object = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max = 500) => v == null || (typeof v === 'string' && v.length <= max)
const integer = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= 100000
export function safeUrl(v: unknown): boolean {
  if (v == null || v === '') return true
  if (typeof v !== 'string' || v.length > 2048 || /[\\\s\u0000-\u001f]/.test(v)) return false
  if (v.startsWith('/') && !v.startsWith('//')) return true
  try { return ['https:', 'http:'].includes(new URL(v).protocol) } catch { return false }
}
export function validSchedule(start: unknown, end: unknown) {
  const date = (v: unknown) => v == null || v === '' || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v)))
  return date(start) && date(end) && (!start || !end || Date.parse(start as string) < Date.parse(end as string))
}
export function validPromotion(b: unknown): boolean {
  if (!object(b) || !status.includes(b.status) || typeof b.slug !== 'string' || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(b.slug) || !object(b.translations)) return false
  if (!text(b.id, 100) || !safeUrl(b.imageUrl) || !safeUrl(b.mobileImageUrl) || !text(b.badge, 80) || !integer(b.priority ?? 0) || !validSchedule(b.startsAt,b.endsAt)) return false
  const p = b.presentation ?? {}
  if (!object(p) || !['photo','forest','cream','blue'].includes(p.theme ?? 'photo') || !['left','center','right'].includes(p.align ?? 'left') || !['card','wide'].includes(p.size ?? 'card') || !['automatic','block'].includes(p.placement ?? 'automatic') || !['none','sun','passport','bagage','coctail','sunglasses','map'].includes(p.sticker ?? 'none')) return false
  const entries = Object.entries(b.translations)
  return entries.every(([locale, copy]) => locales.includes(locale) && object(copy) && text(copy.title, 150) && text(copy.subtitle, 500) && text(copy.description, 3000) && text(copy.cta, 80) && safeUrl(copy.ctaUrl)) && (b.status !== 'published' || entries.some(([,copy]) => typeof copy.title === 'string' && copy.title.trim()))
}
export function validBlock(b: unknown): boolean {
  if (!object(b) || !blockTypes.includes(b.blockType) || !status.includes(b.status) || !['all',...locales].includes(b.locale ?? 'all') || !integer(b.sortOrder ?? 0) || !text(b.id,100) || !text(b.title,150) || !text(b.subtitle) || !validSchedule(b.startsAt,b.endsAt)) return false
  const d = b.data ?? {}
  if (!object(d) || ![d.imageUrl,d.url,d.ctaUrl].every(safeUrl)) return false
  if (b.blockType === 'destinations') return Array.isArray(d.items) && d.items.length <= 12 && d.items.every((i: unknown) => object(i) && typeof i.name === 'string' && !!i.name.trim() && text(i.name,100) && safeUrl(i.image) && text(i.country,100) && text(i.flag,20) && ['small','wide','large'].includes(i.size ?? 'small'))
  if (b.blockType === 'promotion') return typeof d.promotionId === 'string' && !!d.promotionId
  if (['tours','guides'].includes(b.blockType) && d.limit != null) return integer(Number(d.limit)) && Number(d.limit) >= 1 && Number(d.limit) <= 12
  return true
}
