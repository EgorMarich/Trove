import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validPromotion, validBlock, validSchedule, safeUrl } from '../validation.ts'
const promo = {slug:'summer-escape',status:'published',translations:{ru:{title:'На море',ctaUrl:'/tours'}}}
test('accepts legacy campaign and new creative settings',()=>{
  assert.equal(validPromotion(promo),true)
  assert.equal(validPromotion({...promo,mobileImageUrl:'/images/sun.png',presentation:{theme:'blue',size:'wide',align:'right',placement:'block',sticker:'sun'}}),true)
})
test('rejects unsafe links and unsupported settings',()=>{
  for (const url of ['javascript:alert(1)','//evil.example','/\\evil.example','data:text/html,foo','https://']) assert.equal(safeUrl(url),false,url)
  assert.equal(validPromotion({...promo,translations:{ru:{title:'x',ctaUrl:'javascript:alert(1)'}}}),false)
  assert.equal(validPromotion({...promo,presentation:{sticker:'../secret'}}),false)
  assert.equal(validPromotion({...promo,priority:1.5}),false)
})
test('drafts may lack text but published campaigns require a title',()=>{
  assert.equal(validPromotion({...promo,status:'draft',translations:{ru:{title:''}}}),true)
  assert.equal(validPromotion({...promo,translations:{ru:{title:' '}}}),false)
  assert.equal(validPromotion({...promo,translations:{kk:{title:'Саяхат'}}}),true)
})
test('publication interval is ordered and uses explicit timezone',()=>{
  assert.equal(validSchedule(null,null),true)
  assert.equal(validSchedule('2027-01-01T00:00:00Z','2027-01-02T00:00:00Z'),true)
  assert.equal(validSchedule('2027-01-02T00:00:00Z','2027-01-01T00:00:00Z'),false)
  assert.equal(validSchedule('2027-01-01T12:00',null),false)
  assert.equal(validSchedule('invalid',null),false)
})
test('structured editorial blocks',()=>{
  const b = {blockType:'destinations',status:'published',locale:'all',sortOrder:20,data:{items:[{name:'Анталья',image:'/images/sun.png',size:'wide'}]}}
  assert.equal(validBlock(b),true)
  assert.equal(validBlock({...b,data:{items:[{name:'',image:'//evil.example'}]}}),false)
  assert.equal(validBlock({...b,blockType:'promotion',data:{promotionId:'promo_1'}}),true)
  assert.equal(validBlock({...b,blockType:'promotion',data:{}}),false)
  assert.equal(validBlock({...b,blockType:'tours',data:{limit:99}}),false)
  assert.equal(validBlock({...b,locale:'fr'}),false)
  assert.equal(validBlock({...b,blockType:'image',data:{url:'javascript:foo'}}),false)
})
