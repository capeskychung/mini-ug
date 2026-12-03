const { test } = require('node:test')
const assert = require('node:assert/strict')
const { generateKeyPairSync, privateDecrypt, constants } = require('node:crypto')
const { createNas } = require('../server/nas')
const { createServer } = require('../server')

test('NAS login performs RSA check/login and authenticated verify/logout', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } })
  const calls = []
  const nas = createNas('https://nas.example', async (url, options) => {
    calls.push({ url: String(url), ...options })
    return new Response(JSON.stringify({ code: 200, data: String(url).endsWith('/login') ? { token: 'nas-secret', auth_type: 'header' } : true }), { headers: { 'x-rsa-token': Buffer.from(publicKey).toString('base64') } })
  })
  const session = await nas.login('cape', 'secret-password', '123456')
  const payload = JSON.parse(calls[1].body)
  assert.equal(payload.otp, '123456')
  assert.notEqual(payload.password, 'secret-password')
  assert.equal(Buffer.from(payload.password, 'base64').length, 256)
  const decrypted = privateDecrypt({ key: privateKey, padding: constants.RSA_NO_PADDING }, Buffer.from(payload.password, 'base64'))
  assert.equal(decrypted[0], 0)
  assert.equal(decrypted[1], 2)
  const separator = decrypted.indexOf(0, 2)
  assert.ok(separator >= 10)
  assert.equal(decrypted.subarray(separator + 1).toString(), 'secret-password')
  await nas.verify(session); await nas.logout(session)
  assert.equal(calls[2].headers['X-Ugreen-Token'], 'nas-secret')
  assert.equal(calls[0].headers['UG-Client-Id'], calls[3].headers['UG-Client-Id'])
  assert.ok(calls[0].url.endsWith('/ugreen/v1/verify/check'))
})

test('reject missing public key, failed credentials and false NAS session', async () => {
  const fake = (body) => createNas('https://nas.example', async () => new Response(JSON.stringify(body)))
  await assert.rejects(fake({ code: 200 }).login('a', 'b', ''), /公钥/)
  await assert.rejects(fake({ code: 400 }).login('a', 'b', ''), /验证失败/)
  await assert.rejects(fake({ code: 200, data: { is_login: false } }).verify({ clientId: 'id', token: 't' }), /失效/)
})

test('gateway keeps NAS token private, validates input, expires and revokes sessions', async (t) => {
  let time = 1000
  let logoutCount = 0
  const server = createServer({ login: async () => ({ token: 'nas-secret', clientId: 'id' }), verify: async () => {}, logout: async () => { logoutCount++ } }, { now: () => time, ttl: 100 })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = 'http://127.0.0.1:' + server.address().port
  const login = () => fetch(url + '/api/login', { method: 'POST', body: JSON.stringify({ username: 'cape', password: 'secret' }) })
  assert.equal((await fetch(url + '/api/login', { method: 'POST', body: '{}' })).status, 400)
  assert.equal((await fetch(url + '/api/session')).status, 401)
  const { token } = await (await login()).json()
  assert.notEqual(token, 'nas-secret')
  const headers = { Authorization: 'Bearer ' + token }
  assert.equal((await fetch(url + '/api/session', { headers })).status, 200)
  assert.equal((await fetch(url + '/api/logout', { method: 'POST', headers })).status, 200)
  assert.equal(logoutCount, 1)
  assert.equal((await fetch(url + '/api/session', { headers })).status, 401)
  const second = await (await login()).json()
  time += 101
  assert.equal((await fetch(url + '/api/session', { headers: { Authorization: 'Bearer ' + second.token } })).status, 401)
})

test('URL auth mode sends the NAS token only in its expected query parameter', async () => {
  const nas = createNas('https://nas.example', async (url, options) => {
    assert.equal(url.searchParams.get('token'), 'private-token')
    assert.equal(options.headers['X-Ugreen-Token'], undefined)
    return new Response(JSON.stringify({ code: 200, data: true }))
  })
  await nas.verify({ token: 'private-token', clientId: 'id', authType: 'url' })
})
