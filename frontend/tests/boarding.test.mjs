import { test } from 'node:test'
import assert from 'node:assert/strict'
import { flightDay, flightClock, tearDistance } from '../features/tour-detail/model/boarding.ts'

test('only real dates and operator times are printed, without timezone shifts',()=>{
  assert.equal(flightDay('2027-02-29'),'')
  assert.equal(flightDay('08.05.2027'), '8 мая 2027')
  assert.match(flightDay('2028-02-29T23:00:00-03:00'),/^29 /)
  assert.equal(flightClock('2027-05-10T02:15:00+05:00'),'02:15')
  assert.equal(flightClock('7:10'),'07:10')
  for (const value of [undefined, '', '25:01', '10:60','—']) assert.equal(flightClock(value),'')
})
test('pull works with short and wide stubs',()=>{
  assert.equal(tearDistance(124),64)
  assert.equal(tearDistance(820),108)
})
