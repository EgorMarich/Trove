import { databaseEnabled, query, withTransaction } from '../../infrastructure/database/client'
import { randomToken } from '../security/crypto'
import { personalizationStore } from './store'
import type { SavedSearch } from './types'

export async function savedSearches(userId: string) {
  if (!databaseEnabled) return personalizationStore.getSavedSearches(userId)
  return (await query(`SELECT id,name,params,created_at AS "createdAt",created_at AS "updatedAt"
    FROM trove_saved_searches WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 20`,[userId])).rows
}

export async function saveSearch(userId: string, name: string, params: SavedSearch['params']) {
  if (!databaseEnabled) return personalizationStore.createSavedSearch(userId,name,params)
  return withTransaction(async db=>{
    await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[userId])
    const result = await db.query(`INSERT INTO trove_saved_searches(id,user_id,name,params)
      VALUES($1,$2,$3,$4) RETURNING id,name,params,created_at AS "createdAt",created_at AS "updatedAt"`,
      ['search_'+randomToken(8),userId,name.trim().slice(0,80),JSON.stringify(params)])
    await db.query(`DELETE FROM trove_saved_searches WHERE id IN (
      SELECT id FROM trove_saved_searches WHERE user_id=$1 ORDER BY created_at DESC,id DESC OFFSET 20)`,[userId])
    return result.rows[0]
  })
}

export async function removeSearch(userId:string,id:string) {
  if (!databaseEnabled) return personalizationStore.deleteSavedSearch(userId,id)
  return Boolean((await query('DELETE FROM trove_saved_searches WHERE user_id=$1 AND id=$2',[userId,id])).rowCount)
}
