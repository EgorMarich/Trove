import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCatalogQuery, buildCatalogQuery, catalogSearchParams } from '../features/filters/model/catalogQuery.ts'

test('repeated and comma-separated country IDs, filters, and sort survive the URL roundtrip', () => {
  const filters = parseCatalogQuery({
    countryIds: ['4,40', '119', '4'], guests: '3', children: '0', rating: '4.5', stars: '4,5',
    meal: 'AI,BB', sort: 'price-desc', flexible: '3', duration: 'medium',
    dateFrom: '2027-02-10', dateTo: '2027-02-20', priceFrom: '50000', priceTo: '200000',
  })
  assert.deepEqual(filters.countryIds, [4,40,119])
  assert.deepEqual(parseCatalogQuery(buildCatalogQuery(filters)), filters)
  assert.equal(catalogSearchParams(filters).sort, 'price')
  assert.equal(catalogSearchParams(filters).order, 'desc')
  assert.equal(catalogSearchParams(filters).rating, 4.5)
})

test('invalid URL fields do not create NaN, invalid dates or unsupported sort', () => {
  const f = parseCatalogQuery({ priceFrom: 'NaN', priceTo: '-5', rating: '999', countryIds: 'a,0,-1,4', dateFrom: '2026-02-31', sort: 'bad', guests: '2.5' })
  assert.equal(f.priceFrom, 0)
  assert.equal(f.priceTo, 500000)
  assert.equal(f.rating, undefined)
  assert.deepEqual(f.countryIds, [4])
  assert.equal(f.dateFrom, '')
  assert.equal(f.sort, 'recommended')
  assert.equal(f.guests, 2)
})

test('reset serialization removes applied filters and preserves guest count', () => {
  const f = parseCatalogQuery({ guests: '4' })
  const q = buildCatalogQuery(f)
  for (const key of ['priceFrom','priceTo','countryIds','meal','stars','rating','flexible','duration','order']) assert.equal(q[key], undefined)
  assert.equal(q.guests, '4')
  assert.equal(catalogSearchParams(f).priceTo, 500000)
})
