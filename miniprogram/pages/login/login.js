const { request } = require('../../services/api')
Page({
  data: { username: '', password: '', otp: '', loading: false, error: '' },
  onUsername(e) { this.setData({ username: e.detail.value }) },
  onPassword(e) { this.setData({ password: e.detail.value }) },
  onOtp(e) { this.setData({ otp: e.detail.value }) },
  async login() {
    if (this.data.loading) return
    const username = this.data.username.trim()
    if (!username || !this.data.password) return this.setData({ error: '请输入账号和密码' })
    this.setData({ loading: true, error: '' })
    try {
      const result = await request('/api/login', 'POST', { username, password: this.data.password, otp: this.data.otp })
      getApp().globalData.session = { token: result.token, username }
      this.setData({ password: '', otp: '' })
      wx.reLaunch({ url: '/pages/home/home' })
    } catch (error) { this.setData({ error: error.message, password: '' }) }
    finally { this.setData({ loading: false }) }
  }
})
