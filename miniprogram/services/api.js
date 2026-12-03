const { gateway } = require('../config')
function request(path, method = 'GET', data) {
  const session = getApp().globalData.session
  return new Promise((resolve, reject) => wx.request({
    url: gateway + path, method, data, timeout: 20000,
    header: session ? { Authorization: 'Bearer ' + session.token } : {},
    success(res) {
      if (res.statusCode >= 200 && res.statusCode < 300) return resolve(res.data)
      if (res.statusCode === 401 && path !== '/api/login') {
        getApp().globalData.session = null
        wx.reLaunch({ url: '/pages/login/login' })
      }
      reject(new Error((res.data && res.data.error) || '服务暂时不可用'))
    },
    fail() { reject(new Error('无法连接网关，请检查网络、HTTPS 证书和 request 合法域名')) }
  }))
}
module.exports = { request }
