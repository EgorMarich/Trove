import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeApiBase, validApiPath } from '../shared/api/base.ts'

test('public /api and backend origin configurations preserve one API prefix',()=>{
  assert.equal(normalizeApiBase('/api'),'')
  assert.equal(normalizeApiBase('https://trove.example/api/'),'https://trove.example')
  assert.equal(normalizeApiBase('http://backend:3001'),'http://backend:3001')
  assert.equal(normalizeApiBase('http://localhost:3001/'),'http://localhost:3001')
})
test('credentials are not sent to arbitrary request URLs or traversal targets',()=>{
  for(const p of ['https://evil.test/api','//evil.test/api','/api/../outside','/api/%2e%2e/outside','/api\\@evil.test','/apix/test'])assert.equal(validApiPath(p),false)
  for(const p of ['/api','/api/tours?guests=2','/api/admin/commerce'])assert.equal(validApiPath(p),true)
  for(const base of ['https://name:secret@evil.test','https://trove.example/other','https://trove.example/api?x=1'])assert.throws(()=>normalizeApiBase(base))
})
