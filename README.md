# 绿联 NAS 微信小程序

原生微信小程序 + 无第三方依赖的 Node.js 登录网关。当前仓库最初只有 README，没有小游戏 demo；此版本建立适合表单与后续文件管理的小程序结构（不是小游戏 Canvas 工程）。

## 当前功能

- NAS 本地账号、密码、可选 OTP 登录；check 公钥获取 → RSA PKCS#1 v1.5 加密 → login。
- 登录后显示账号，调用 NAS is_login 验证连接，支持退出。
- 密码不落盘；NAS token 只存在网关内存，小程序仅持有随机网关会话；支持 NAS URL/header 两种 token 模式。
- 会话 30 分钟后重新登录，网关重启后全部失效；不自动重试密码、不持久化账号或会话。
- 请求超时、输入校验、登录频率限制与中文错误提示。

## 本地启动

1. 安装 Node.js 22 以上版本。
2. 复制 `.env.example` 为 `.env`，把 `NAS_ORIGIN` 改成自己的 NAS Web/API 源地址（含实际端口，不含 `/ugreen` 路径）。网关必须能访问该设备。
3. `npm start`，默认只监听 `127.0.0.1:3000`。`GET /health` 只表示网关进程在线，不代表 NAS 登录成功。
4. 微信开发者工具导入仓库根目录，选择自己的小程序 AppID；默认 touristappid 仅用于初步打开工程。
5. `miniprogram/config.js` 中设置网关地址。开发工具本地调试 HTTP 时需在本地设置临时关闭合法域名校验；正式配置保留了校验。
6. 输入 NAS **本地账号**与密码，有两步验证时填写当前 OTP。进入首页点击验证连接，然后退出并确认返回登录页。

`npm test` 执行协议与网关集成测试，使用模拟 NAS，不连接真实设备。

## 真机 / 正式环境

- 手机不能访问开发电脑的 `127.0.0.1`。为网关提供手机可达的 HTTPS 域名、有效证书，并在微信后台加入 request 合法域名。
- 在 HTTPS 反向代理后运行网关；只把网关暴露给小程序，避免暴露 NAS 管理端口。网关是受信任组件，会在内存短暂处理密码，应由设备所有者自行管理。
- 网关到 NAS 的 TLS 校验保持启用。自签证书通过 `NODE_EXTRA_CA_CERTS` 配置信任根证书，不关闭证书校验。仅隔离本地调试可使用 HTTP NAS 地址。
- 需要其他监听地址时显式设置 HOST。反代应限制请求体并增加按客户端的限速；内置限速按直接连接 IP 每分钟 10 次，反代下可能共享额度，不信任任意转发头。
- 不记录请求体、Authorization、NAS URL 查询串或响应 token；反代日志也需隐藏相关内容。

## 目录

- `miniprogram/pages`：登录和连接状态页。
- `miniprogram/services/api.js`：网关调用和登录失效处理。
- `server/nas.js`：UGOS Pro 协议适配。
- `server/index.js`：固定 NAS 目标的 HTTP 网关与内存会话。
- `tests/auth.test.js`：RSA 密文、协议错误、会话失效和退出测试。

## 兼容性与待验证

登录协议参考 [ugnas-api 的协议观察](https://github.com/Fracizz/ugnas-api/blob/6b9dbda9adb3c60e4a990d9690ebc04aaf49c4e3/docs/api-login-filelist.md)，属于非官方接口，固件差异可能需要调整。实现未使用或复制该项目的源代码。

此版本不包含 UGREENlink 云中继、验证码图片、人机验证或登录后报文加密模式；若设备要求这些能力，当前会返回失败。OTP 字段已接入，尚未验证真实设备行为。网关会话失效后要求重新登录，不自动刷新 NAS token。

交付时未获得 NAS 地址、固件版本与设备测试条件，未执行微信开发者工具/真机验证，不能声称已登录用户 NAS。验收需在用户环境检查：正确密码、错误密码、OTP、断网、NAS 会话失效与退出。不要在 issue、代码或日志中粘贴密码和 token。
