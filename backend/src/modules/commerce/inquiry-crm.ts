import { query, withTransaction } from '../../infrastructure/database/client'

const decimal = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/
const text = (value:unknown, max:number) =>
  typeof value === 'string' && value.length <= max && !value.includes('\0') ? value.trim() : null

export function parseEdit(value:unknown) {
  if (!value || typeof value !== 'object') return null
  const body = value as Record<string,unknown>
  const {revision, outcome, sale, commission, currency} = body
  const note = text(body.note,1000)
  const agency = text(body.agency,120)
  const owner = text(body.owner,128)
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
      note === null || agency === null || !owner) return null
  const common = {revision, note, agency, owner}
  if (outcome === 'sold') {
    if (typeof sale !== 'string' || typeof commission !== 'string' ||
        !decimal.test(sale) || !decimal.test(commission) || Number(sale) <= 0 ||
        Number(commission) > Number(sale) || typeof currency !== 'string' ||
        !['RUB','EUR','USD'].includes(currency)) return null
    return {...common, outcome, sale, commission, currency, reason:null}
  }
  const reason = text(body.reason,300)
  if (outcome !== 'lost' && outcome !== null || outcome === 'lost' && !reason) return null
  return {...common, outcome, reason:outcome ? reason : null, sale:null, commission:null, currency:null}
}

const staff = "SELECT id, concat_ws(' ',first_name,last_name) AS name FROM users WHERE role='admin' AND status='active'"

export async function inquiryQueue(before:string|null, filter:string, mine:string|null) {
  const result = await query(`SELECT i.id, offer_id, snapshot, customer_name, channel, contact, note, state, created_at,
    revision, owner_id, agency, outcome, reason, currency, sale, commission,
    (SELECT concat_ws(' ',first_name,last_name) FROM users WHERE id=i.owner_id) AS owner_name
    FROM tour_inquiries i WHERE ($1::bigint IS NULL OR id < $1)
      AND (CASE WHEN $2='open' THEN state <> 'closed' ELSE state=$2 OR outcome=$2 END)
      AND ($3::text IS NULL OR owner_id=$3)
    ORDER BY id DESC LIMIT 51`,[before,filter,mine])
  return {items:result.rows.slice(0,50),more:result.rows.length>50,staff:(await query(staff+' ORDER BY name,id')).rows}
}

export async function inquiryHistory(id:string) {
  return (await query(`SELECT revision, actor_name, changes, created_at FROM inquiry_events
    WHERE inquiry_id=$1 ORDER BY revision DESC`,[id])).rows
}

export async function editInquiry(id:string, actor:string, edit:NonNullable<ReturnType<typeof parseEdit>>) {
  return withTransaction(async db => {
    const row = (await db.query('SELECT state,revision,owner_id,agency FROM tour_inquiries WHERE id=$1 FOR UPDATE',[id])).rows[0]
    if (!row || row.state==='closed' || row.revision!==edit.revision || (row.state==='new' && edit.outcome)) return false
    const people = (await db.query(staff+' AND id IN ($1,$2) FOR SHARE',[actor,edit.owner])).rows
    const author = people.find(p=>p.id===actor)
    const owner = people.find(p=>p.id===edit.owner)
    if (!author || !owner) return false
    const changes:Record<string,unknown> = {}
    if (row.owner_id!==edit.owner) changes.owner=owner.name
    if ((row.agency??'')!==edit.agency) changes.agency=edit.agency
    if (edit.note) changes.note=edit.note
    if (edit.outcome==='sold') Object.assign(changes,{sale:edit.sale,commission:edit.commission,currency:edit.currency})
    if (edit.reason) changes.reason=edit.reason
    const state=edit.outcome ? 'closed' : 'working'
    if (row.state!==state) changes.state=edit.outcome || state
    if (!Object.keys(changes).length) return false
    await db.query(`UPDATE tour_inquiries SET revision=revision+1, updated_at=now(), state=$2,
      owner_id=$3, agency=$4, outcome=$5, reason=$6, currency=$7, sale=$8, commission=$9 WHERE id=$1`,
      [id,state,edit.owner,edit.agency||null,edit.outcome,edit.reason,edit.currency,edit.sale,edit.commission])
    await db.query(`INSERT INTO inquiry_events(inquiry_id,revision,actor_id,actor_name,changes)
      VALUES ($1,$2,$3,$4,$5)`,[id,edit.revision+1,actor,author.name,changes])
    return true
  })
}
