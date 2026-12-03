const http = require('node:http')
const { randomBytes } = require('node:crypto')
const { createNas, ApiError } = require('./nas')
function createServer(nas, { ttl = 30 * 60 * 1000, now = Date.now } = {}) {
  const sessions = new Map()
  const attempts = new Map()
  const server = http.createServer(async (req, res) => {
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)) }
    try {
      for (const [key, value] of sessions) if (value.expires <= now()) sessions.delete(key)
      for (const [key, value] of attempts) if (value.expires <= now()) attempts.delete(key)
      if (req.url === '/health' && req.method === 'GET') return send(200, { ok: true })
      if (req.url === '/api/login' && req.method === 'POST') {
        const ip = req.socket.remoteAddress
        const attempt = attempts.get(ip) || { count: 0, expires: now() + 60000 }
        if (++attempt.count > 10) throw new ApiError(429, '登录过于频繁，请一分钟后重试')
        attempts.set(ip, attempt)
        if (sessions.size >= 1000) throw new ApiError(503, '会话已满，请稍后重试')
        let raw = ''
        for await (const chunk of req) { raw += chunk; if (Buffer.byteLength(raw) > 4096) throw new ApiError(413, '请求过大') }
        let body
        try { body = JSON.parse(raw) } catch { throw new ApiError(400, '请求格式不正确') }
        if (!body || typeof body.username !== 'string' || !body.username.trim() || body.username.length > 128 || typeof body.password !== 'string' || !body.password || body.password.length > 256 || (body.otp !== undefined && (typeof body.otp !== 'string' || !/^\d{0,8}$/.test(body.otp)))) throw new ApiError(400, '请检查账号、密码与验证码格式')
        const session = await nas.login(body.username.trim(), body.password, body.otp || '')
        const token = randomBytes(32).toString('hex')
        sessions.set(token, { ...session, expires: now() + ttl })
        return send(200, { token })
      }
      if (!((req.url === '/api/session' && req.method === 'GET') || (req.url === '/api/logout' && req.method === 'POST'))) return send(404, { error: '接口不存在' })
      const key = (req.headers.authorization || '').replace(/^Bearer /, '')
      const session = sessions.get(key)
      if (!session) throw new ApiError(401, '会话已失效，请重新登录')
      if (req.url === '/api/logout') {
        sessions.delete(key)
        await nas.logout(session)
      } else {
        try { await nas.verify(session) }
        catch (error) { if (error.status === 401) sessions.delete(key); throw error }
      }
      send(200, { ok: true })
    } catch (error) {
      send(error.status || 502, { error: error.status ? error.message : '无法连接 NAS，请检查设备地址、证书与网络' })
    }
  })
  server.requestTimeout = 15000
  return server
}
if (require.main === module) {
  if (!process.env.NAS_ORIGIN) throw new Error('请配置 NAS_ORIGIN，参考 .env.example')
  createServer(createNas(process.env.NAS_ORIGIN)).listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => console.log('NAS 网关已启动'))
}
module.exports = { createServer }
