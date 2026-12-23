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
