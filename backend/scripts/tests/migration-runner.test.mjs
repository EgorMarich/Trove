import test from 'node:test'
import assert from 'node:assert/strict'
import { runMigrations, migrationChecksum } from '../migration-runner.mjs'
const first = {name:'001_initial.sql',sql:'CREATE TABLE example(id int)'}
const second = {name:'002_second.sql',sql:'ALTER TABLE example ADD COLUMN test int'}
function fakeClient(existing = [], failSql) {
  const calls = [], applied = new Map(existing.map(x=>[x.version,x.checksum]))
  let pending = null
  return {
    calls, applied, async query(sql,values) {
      calls.push([sql,values])
      if(sql === 'SELECT version, checksum FROM schema_migrations')return {rows:[...applied].map(([version,checksum])=>({version,checksum}))}
      if(sql === 'BEGIN')pending=[]
      if(sql.startsWith('INSERT INTO schema_migrations'))pending.push(values)
      if(sql===failSql)throw Error('simulated failure')
      if(sql==='COMMIT'){for(const [key,value] of pending)applied.set(key,value);pending=null}
      if(sql==='ROLLBACK')pending=null
      return {rows:[]}
    }
  }
}
const silent=()=>{}
test('ordered filenames, atomic ledger and repeatable invocation',async()=>{
  const client=fakeClient()
  assert.deepEqual(await runMigrations(client,[second,first],silent),[first.name,second.name])
  assert.equal(client.applied.get(first.name),migrationChecksum(first.sql))
  assert.deepEqual(await runMigrations(client,[first,second],silent),[])
  assert.equal(client.calls.filter(c=>c[0]===first.sql).length,1)
  const index=client.calls.findIndex(c=>c[0]===first.sql)
  assert.deepEqual(client.calls.slice(index-1,index+3).map(c=>c[0]),['BEGIN',first.sql,'INSERT INTO schema_migrations(version, checksum) VALUES ($1,$2)','COMMIT'])
})
test('failed SQL rolls back; no migration record and lock released',async()=>{
  const client=fakeClient([],second.sql)
  await assert.rejects(runMigrations(client,[first,second],silent),/MIGRATION_FAILED:002/)
  assert.equal(client.applied.size,1)
  assert.equal(client.calls.at(-2)[0],'ROLLBACK')
  assert.match(client.calls.at(-1)[0],/pg_advisory_unlock/)
})
test('checksum drift and unknown schema version stop before executing SQL',async()=>{
  const drift=fakeClient([{version:first.name,checksum:'old'}])
  await assert.rejects(runMigrations(drift,[first],silent),/MIGRATION_CHECKSUM_MISMATCH/)
  assert.ok(!drift.calls.some(c=>c[0]===first.sql))
  const newer=fakeClient([{version:'003_other.sql',checksum:null}])
  await assert.rejects(runMigrations(newer,[first],silent),/UNKNOWN_APPLIED_MIGRATION/)
})
test('legacy recorded migrations are not replayed; CRLF and LF have the same checksum',async()=>{
  const client=fakeClient([{version:first.name,checksum:null}])
  assert.deepEqual(await runMigrations(client,[first,second],silent),[second.name])
  assert.ok(!client.calls.some(c=>c[0]===first.sql))
  assert.equal(migrationChecksum('one\r\ntwo'),migrationChecksum('one\ntwo'))
})
