const { publicEncrypt, constants, randomUUID } = require('node:crypto')
class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
function createNas(origin, fetcher = fetch) {
  const base = new URL(origin)
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw new Error('NAS_ORIGIN 必须为 HTTP(S) 源地址，不包含路径或凭据')
  async function call(path, { method = 'GET', data, token, clientId, authType = 'header' } = {}) {
    const url = new URL('/ugreen/v1/verify/' + path, base)
    if (token && authType === 'url') url.searchParams.set('token', token)
    const response = await fetcher(url, {
      method, redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', 'UG-Agent': 'PC/WEB', 'UG-Client-Id': clientId, 'Client-Id': clientId, ...(token && authType !== 'url' ? { 'X-Ugreen-Token': token } : {}) },
      body: data ? JSON.stringify(data) : undefined
    })
    if (!response.ok) throw new ApiError(response.status === 401 ? 401 : 502, 'NAS 请求失败，请检查设备连接或重新登录')
    let body
    try { body = await response.json() } catch { throw new ApiError(502, 'NAS 返回格式不正确') }
    if (body.code !== 200) throw new ApiError(path === 'login' || path === 'is_login' ? 401 : 502, 'NAS 验证失败，请检查账号、密码、动态验证码及固件兼容性')
    return { data: body.data, headers: response.headers }
  }
  return {
    async login(username, password, otp) {
      const clientId = randomUUID()
      const check = await call('check', { method: 'POST', data: { username }, clientId })
      const encoded = check.headers.get('x-rsa-token')
      if (!encoded) throw new ApiError(502, 'NAS 未提供密码公钥，当前固件可能不兼容')
      let encrypted
      try {
        encrypted = publicEncrypt({ key: Buffer.from(encoded, 'base64').toString('utf8'), padding: constants.RSA_PKCS1_PADDING }, Buffer.from(password)).toString('base64')
      } catch { throw new ApiError(502, 'NAS 公钥无效或密码超出加密长度') }
      const { data } = await call('login', { method: 'POST', clientId, data: { username, password: encrypted, otp, keepalive: false, is_simple: false } })
      if (!data || typeof data.token !== 'string' || !data.token) throw new ApiError(502, 'NAS 未返回登录令牌')
      return { token: data.token, clientId, authType: data.auth_type || 'url' }
    },
    async verify(session) {
      const { data } = await call('is_login', session)
      if (data === false || (data && (data.is_login === false || data.is_login === 0))) throw new ApiError(401, 'NAS 会话已失效，请重新登录')
    },
    async logout(session) { await call('logout', session) }
  }
}
module.exports = { createNas, ApiError }
