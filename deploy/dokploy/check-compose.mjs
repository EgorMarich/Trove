import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const {services,networks} = JSON.parse(readFileSync(process.argv[2],'utf8'))
const {TROVE_ENV:env,TROVE_RELEASE:sha,TROVE_DOMAIN:domain} = process.env
assert.equal(networks.data.internal,true)
assert.equal(networks.edge.external,true)
for(const [name,service] of Object.entries(services)){
  assert.ok(!service.ports?.length && !service.build && !service.container_name, name)
  if (name!=='backend' && name!=='frontend') assert.ok(!service.networks?.edge)
}
for (const name of ['guard','migrate','backend','frontend']) {
  const component = name==='frontend' ? name : 'backend'
  assert.equal(services[name].image,'ghcr.io/egormarich/trove-'+component+':'+sha)
}
assert.equal(services.backend.depends_on.migrate.condition,'service_completed_successfully')
assert.equal(services.backend.environment.FRONTEND_ORIGIN,'https://'+domain)
assert.equal(services.frontend.environment.NUXT_API_INTERNAL_BASE_URL,'http://trove-'+env+'-api:3001')
assert.equal(services.backend.environment.PAYMENT_PROVIDER,'disabled')
for (const [component,id,port] of [['frontend','web','3000'],['backend','api','3001']]) {
  const key = 'trove-'+env+'-'+id
  const labels = services[component].labels
  const prefix = 'traefik.http.routers.'+key+'.'
  assert.equal(labels[prefix+'entrypoints'],'websecure')
  assert.equal(labels[prefix+'tls.certresolver'],'letsencrypt')
  assert.equal(labels[prefix+'middlewares'],key+'-access')
  assert.equal(labels[prefix+'rule'],'Host(`'+domain+'`)'+
    (id==='api'?' && (Path(`/api`) || PathPrefix(`/api/`))':''))
  assert.equal(labels['traefik.http.middlewares.'+key+'-access.ipallowlist.sourcerange'],process.env.TROVE_ALLOWED_CIDRS)
  assert.equal(labels['traefik.http.services.'+key+'.loadbalancer.server.port'],port)
}
console.log(env,'Compose checks passed')
