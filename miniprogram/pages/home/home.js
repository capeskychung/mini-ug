const { request } = require('../../services/api')
Page({
  data: { username: '', status: '正在验证连接…', loading: false, error: '' },
  onLoad() {
    const session = getApp().globalData.session
    if (!session) return wx.reLaunch({ url: '/pages/login/login' })
    this.setData({ username: session.username })
    this.verify()
  },
  async verify() {
    if (this.data.loading) return
    this.setData({ loading: true, error: '', status: '正在验证连接…' })
    try { await request('/api/session'); this.setData({ status: '已连接 NAS' }) }
    catch (error) { this.setData({ error: error.message, status: '连接未确认' }) }
    finally { this.setData({ loading: false }) }
  },
  async logout() {
    this.setData({ loading: true })
    try { await request('/api/logout', 'POST') }
    catch (_) { wx.showToast({ title: '本地已退出，NAS 会话可能尚未注销', icon: 'none' }) }
    finally { getApp().globalData.session = null; wx.reLaunch({ url: '/pages/login/login' }) }
  }
})
