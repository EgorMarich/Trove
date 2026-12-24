import test from 'node:test'
import assert from 'node:assert/strict'
import { affiliateUrl, attribution, commerceMode, configuredPartnerLink, configuredPartners, nativeCheckoutAllowed, parseClick, parseSale } from '../model'
const clickId = 'trv_' + 'a'.repeat(32)
const capabilities = { search: true, priceCheck: true, booking: true, redirect: true }

test('Sletat package is explicitly generic partner search, never direct booking', () => {
  assert.deepEqual(commerceMode('sletat', capabilities, 'package'), { mode: 'partner-search', nativeCheckout: false })
  assert.equal(commerceMode('sletat', capabilities, undefined).mode, 'search-only')
  assert.equal(commerceMode('booking-com', capabilities, 'hotel').mode, 'offer-redirect')
  assert.equal(commerceMode('booking-com', { ...capabilities, redirect: false }, 'hotel').mode, 'search-only')
  assert.equal(commerceMode('other', capabilities, 'package').mode, 'search-only')
})
test('new real payments fail closed even if providers advertise native booking', () => {
  for (const provider of ['sletat','booking-com','future','mock-b']) {
    assert.equal(nativeCheckoutAllowed(provider, capabilities, true, { NODE_ENV: 'development', PAYMENT_PROVIDER: 'mock-payment' }), false)
    assert.equal(nativeCheckoutAllowed(provider, capabilities, true, { NODE_ENV: 'production', PAYMENT_PROVIDER: 'yookassa' }), false)
  }
  assert.equal(nativeCheckoutAllowed('mock-a', capabilities, true, { NODE_ENV: 'production' }), false)
  assert.equal(nativeCheckoutAllowed('mock-a', capabilities, true, { NODE_ENV: 'beta' }), false)
  assert.equal(nativeCheckoutAllowed('mock-a', capabilities, true, { NODE_ENV: 'development', PAYMENT_PROVIDER: 'yookassa' }), false)
  assert.equal(nativeCheckoutAllowed('mock-a', capabilities, false, { NODE_ENV: 'test' }), false)
  assert.equal(nativeCheckoutAllowed('mock-a', undefined, true, { NODE_ENV: 'test' }), false)
  assert.equal(nativeCheckoutAllowed('mock-a', capabilities, true, { NODE_ENV: 'test' }), true)
})
test('only explicitly enabled, approved short links are listed', () => {
  assert.deepEqual(configuredPartners({ COMMERCE_TRAVELATA_LINK: 'https://tp.st/Abc123' }), [])
  const partners = configuredPartners({ COMMERCE_AFFILIATE_ENABLED: 'true', COMMERCE_TRAVELATA_LINK: 'https://tp.st/Abc123', COMMERCE_LEVEL_TRAVEL_LINK: 'https://example.org/Abc123' })
  assert.deepEqual(partners.map(p => p.id), ['travelata'])
})
test('short links reject lookalike hosts, credentials, HTTP, fragments and paths', () => {
  for (const invalid of ['http://tp.st/abc', 'https://tp.st.example.org/abc', 'https://tp.st@evil.test/abc', 'https://user@tp.st/abc', 'https://tp.st:444/abc','https://tp.st/abc#fragment','https://tp.st/abc/def','javascript:alert(1)']) assert.equal(configuredPartnerLink(invalid), null)
  assert.throws(() => affiliateUrl('https://example.org/abc', clickId))
  assert.throws(() => affiliateUrl('https://tp.st/abc', 'email@example.org'))
  const result = new URL(affiliateUrl('https://tp.st/Abc123?sub_id=old&sub_id=old2', clickId))
  assert.equal(result.host, 'tp.st')
  assert.deepEqual(result.searchParams.getAll('sub_id'), [clickId])
})
test('campaign fields are bounded slugs and never forwarded to partner', () => {
  assert.deepEqual(attribution({ source:'VK',medium:'social',campaign:'Winter_2026',content:'a@example.org', userId:'123' }), { source:'vk', medium:'social', campaign:'winter_2026', content:null })
  assert.deepEqual(attribution({ source:'https://bad.test', campaign:'ignored' }), { source:'direct', medium:null, campaign:null, content:null })
  assert.equal(attribution({ source:'x'.repeat(65) }).source, 'direct')
  assert.equal(new URL(affiliateUrl('https://tp.st/Abc', clickId)).searchParams.has('utm_source'), false)
})
test('click input only accepts partner enum and bounded offer id', () => {
  assert.ok(parseClick({ partnerId:'travelata',offerId:'sletat-12-34' }))
  assert.equal(parseClick({ partnerId:'evil', offerId:'anything' }), null)
  assert.equal(parseClick({ partnerId:'travelata', offerId:'invalid id' }), null)
  assert.equal(parseClick({ partnerId:'level-travel', offerId:'a'.repeat(257) }), null)
})
test('sale input validates references, status, currency and exact decimal commission', () => {
  const valid = { partnerId:'travelata', clickId, orderId:'ord-12', status:'confirmed', currency:'RUB',commission:'125.05' }
  assert.deepEqual(parseSale(valid),valid)
  for (const patch of [{clickId:'x'},{partnerId:'unknown'},{orderId:'user@example.org'},{status:'paid'},{currency:'XXX'},{commission:'-1'},{commission:'3.14159'},{commission:30},{commission:'1e9'}]) assert.equal(parseSale({...valid,...patch}),null)
  assert.ok(parseSale({...valid,status:'rejected',commission:'0'}))
})
