import { test } from 'node:test'
import assert from 'node:assert/strict'
import { basisName, day, money, priceDelta, statusLabel } from '../features/radar/model/radar.ts'

test('price formatting preserves the currency; changes use currency units', () => {
  assert.match(money(100000,'RUB'), /100\s000/)
  assert.match(money(420,'EUR'), /€/)
  assert.equal(priceDelta(100000,90000),-10000)
  assert.equal(priceDelta(0.3,0.2),-0.1)
  assert.equal(priceDelta(100,100),0)
})
test('status distinguishes observed, scheduled disabled, unavailable, expired and errors', () => {
  assert.equal(statusLabel({mode:'observed',status:'tracking'},true),'Ожидаем новое наблюдение')
  assert.equal(statusLabel({mode:'scheduled',status:'tracking'},false),'Автопроверка выключена')
  assert.equal(statusLabel({mode:'scheduled',status:'tracking'},true),'Автопроверка включена')
  assert.equal(statusLabel({mode:'scheduled',status:'error'},true),'Последняя проверка не удалась')
  assert.equal(statusLabel({mode:'scheduled',status:'unavailable'},true),'Точный вариант не найден')
  assert.equal(statusLabel({mode:'observed',status:'expired'},true),'Дата поездки наступила')
  assert.match(day('2027-01-01'),/1 янв/)
  assert.match(basisName('offer'),/уточняется/)
})

import { priceHistory, nearestPosition } from '../features/radar/model/priceHistory.ts'
const point=(day,amount)=>({observedAt:'2027-01-0'+day+'T12:00:00Z',amount})
test('history handles sparse observations and suppresses early assessments',()=>{
  assert.equal(priceHistory([]),null)
  const short=priceHistory([point(1,111),point(1,112),point(2,100),point(3,100),point(4,NaN)])
  assert.equal(short.difference,null)
  assert.equal(short.series.length,3)
  assert.equal(priceHistory([point(1,50)]).series[0].y,50)
})
test('minimum, average and delta use change points, not view counts',()=>{
  const stats=priceHistory([point(5,90.01),point(1,110.01),point(2,100.01)])
  assert.equal(stats.average,100.01)
  assert.equal(stats.minimum,90.01)
  assert.equal(stats.atMinimum,true)
  assert.equal(stats.difference,-10)
  assert.equal(stats.series[1].x,25)
  assert.equal(nearestPosition(stats.series,26),1)
  assert.equal(nearestPosition(stats.series,99),2)
  assert.equal(priceHistory([point(1,90),point(2,100),point(3,110)]).difference,10)
})
