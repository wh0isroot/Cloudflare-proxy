

<div align="center">

# Workers & Snippets deploy VLESS + trojan + shadowsocks

**中文** | [English](README_EN.md)

Telegram交流反馈群组: https://t.me/eooceu

基于 Cloudflare Workers & Snippets 的高性能 VLESS+trojan 代理服务

YouTube视频部署教程：https://youtu.be/GEcKz2NoKlM

Shadowsocks部署视频教程：https://youtu.be/hUPN_69Atow

pages部署视频教程：https://www.youtube.com/watch?v=kNi6OwJ_e5k

</div>

## 功能特性

- 🚀 基于 Cloudflare Workers 和 snippets 的高性能代理
- 🌐 vless + trojan 双协议支持
- 🔐 密码保护的主页访问
- 📱 支持多种客户端(v2rayN,shadowrocket,loon,karing,clash,sing-box,Surge等)
- 🌐 自动故障转移和负载均衡
- 📊 实时连接测试和状态监控
- 📊 默认禁用speedtest测速

## 生成混淆版

使用 Node.js 24 在仓库根目录运行以下命令。

```sh
npm ci
npm run build
```

脚本先用 Terser 压缩代码并重命名内部标识符，再对 `proxy`、`Surge`、`VLESS`、`Trojan` 等关键词及其大小写变体做 Unicode 转义。完整词表见 [构建脚本](scripts/build.mjs)。转义只作用于 `dist/` 中的 5 个 JavaScript 文件，运行时的环境变量名、订阅链接、客户端配置和页面文字保持原样。

构建保留原目录结构，不生成源码映射。可用 `npm test` 运行源码和混淆版的 HTTP 测试，并检查生成文件中的关键词。

- **主 Worker** 使用 `dist/_worker.js`。在 [Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) 中设置自己的 `UUID` 和 `PASSWORD`。如果之前使用公开默认值，请换新凭据并更新客户端订阅。
- **独立脚本** 任选 `dist/snippets.js`、`dist/trojan.js`、`dist/shadowsocks.js` 或 `dist/xhttp/xhttp.js`。复制到部署编辑器后，将唯一的 `REPLACE_WITH_UUID` 替换为自己的随机小写 UUID。可用 `node -p "crypto.randomUUID()"` 在本地生成。

混淆无法隐藏写入脚本的凭据。请勿分享替换后的文件或订阅链接。再次构建会覆盖 `dist/` 中的同名文件，该目录已加入 Git 忽略列表。

## 环境变量配置

### 必需变量

| 变量名 | 描述 | 默认值 | 示例 |
|--------|------|--------|------|
| `PASSWORD` | 主页访问密码，未设置时无法登录 | 无 | 独立的强密码 |
| `UUID` 或 `uuid` | 节点 UUID，未设置或格式错误时仅开放 `/health` | 无 | 随机生成的小写 UUID |

### workers可选变量

| 变量名 | 描述 | 默认值 | 示例 |
|--------|------|--------|------|
| `PROXYIP`或`proxyip`或`proxyIP` | 代理服务器IP列表 | `ProxyIP.CMLiussss.net` | `tw.tp81.netlib.re` |
| `SUB_PATH`或`subpath` | 订阅路径 | 当前 UUID | `sub` |
| `DISABLE_TOP50` | 设为 `true` 只使用主 Worker 的原有入口，跳过远程列表 | `false` | `true` |
| `DISABLE_TROJAN`或`CLOSE_TROJAN` | 是否关闭Trojan协议，true关闭，false开启 | `false` | 默认开启 |

## 部署步骤

1. **登录 Cloudflare Dashboard**
   - 访问 [Cloudflare Dashboard](https://dash.cloudflare.com/)
   - 登录你的账户

2. **创建 Worker**
   - 点击 "Workers & Pages"
   - 点击 "Create application"
   - 选择 "Create Worker"
   - 输入 Worker 名称(不要带vless,proxy之类的关键词，建议默认)

3. **上传代码**
   - 将混淆版 `dist/_worker.js` 的全部内容复制到编辑器
   - 点击 右上角 "Deploy"

4. **配置环境变量**
   - 在 Worker 设置中找到 "Settings" → "Variables"
   - 将 `PASSWORD` 和 `UUID` 分别添加为 Secret
   - 点击 "Save"

5. **绑定并验证自定义域名**
   - 选择该 Worker → Settings → Domains & Routes → Add → [Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)，填写一个空闲子域名。Cloudflare 会自动配置 DNS。
   - 打开 `https://你的域名/health`，确认显示 `{"ok":true}` 后，访问首页并登录。
   - 如果自定义域名返回 [522](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-522/)，可用已启用的 `workers.dev` 地址访问同一个 `/health`。若默认地址正常，请确认自定义域名绑定到当前 Worker，并检查是否有其他 Worker 的路由优先匹配该域名。
   - 如果返回 [1101](https://developers.cloudflare.com/workers/observability/errors/)，在该 Worker 的 [Observability](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) 中查看对应请求的异常。分享日志前请隐藏订阅地址和凭据。

## Surge 订阅

部署后，打开订阅中心，复制 **Surge 订阅** 链接，在 Surge 中通过 URL 安装配置。脚本直接生成托管配置，更新间隔为 24 小时。局域网直连，其他流量默认自动选节点，也可在 `Cloudflare` 策略组中手动切换。

| 脚本 | 订阅地址 |
|------|------|
| `_worker.js` | `https://你的域名/<SUB_PATH>?format=surge`，未设置路径时使用 UUID |
| `snippets.js`、`trojan.js`、`xhttp/xhttp.js` | `https://你的域名/sub/<UUID>?format=surge`，如自定义了 Trojan 订阅路径，请替换 UUID |

已有自己的配置时，把链接中的 `format=surge` 改为 `format=surge-list`，即可在策略组的 `policy-path` 中仅订阅节点。通用订阅地址会自动识别 Surge，其他客户端默认仍使用 Base64。请妥善保管订阅链接。

主 Worker 生成 Surge 和 Base64 订阅时，会保留原有 10 个入口的名称和顺序，再按 [Top 50](https://raw.githubusercontent.com/LancelotRar/best-cf-ips/main/best-cf-ip-scanned-top50.txt) 的顺序追加所有地区的有效入口。相同 IP 和端口只追加一次。列表完整时，VLESS 和 Trojan 各有 60 条配置。更新 Worker 后，刷新原订阅链接即可。

新增名称中的地区代码来自榜单，例如 `SG-Top01`。它不保证实际出口地区，也不会更改 `PROXYIP`。Worker 只向上游请求公开列表，不转发订阅链接或凭据。若读取失败、超过 3 秒或没有有效条目，仍会返回原有节点。

[VLESS](https://manual.nssurge.com/policies/vless.html)（含 XHTTP）需要 Surge iOS 6.0 或 Mac 6.12 及以上版本。旧版客户端可使用主 Worker 的 [Trojan](https://manual.nssurge.com/policies/trojan.html) 节点，请保持 Trojan 开启。独立的 `shadowsocks.js` 使用 WebSocket 插件，未提供 Surge 订阅。

## snippets / workers 路径进阶用法

### 相关路径说明
<img width="700" height="600" alt="image" src="https://github.com/user-attachments/assets/86b3dd1d-bbca-4786-9bb3-430bf6700024" />

| 类型 | 示例 | 说明 |
|------|------|------|
| **默认路径** | `/?ed=2560` | 使用代码里设置的默认 `proxyip` |
| **域名 proxyip** | `/?ed=2560&proxyip=proxyip.domain.com` 或 `proxyip=proxyip.domain.com`  | 使用域名形式的 `proxyip` |
| **带端口的 proxyip** | `/?ed=2560&proxyip=ip:port` 或 `/proxyip=ip:port` | 使用带端口的 `proxyip` |
| **SOCKS5** | `/?ed=2560&proxyip=socks://user:pass@host:port` 或 `/proxyip=socks://user:pass@host:port` | 使用全局 SOCKS5 出站 协议头可为socks5 |
| **HTTP** | `/?ed=2560&proxyip=http://user:pass@host:port` 或 `/proxyip=http://user:pass@host:port` | 使用全局 HTTP/HTTPS 出站 |


## cloudns 双向解析域名部署snippets统一使用的域名前缀
```bash
_acme-challenge
```

## shadowsocks 节点参数对照图
节点path为SSpath变量或uuid开头，示例：`/5dc15e15-f285-4a9d-959b-0e4fbdd77b63/?ed=2560`   

带proxyip的示例：`/5dc15e15-f285-4a9d-959b-0e4fbdd77b63/?ed=2560&proxyip=xxxx`  v2rayN上设置全局socks5或http出站

小火箭示例: `/5dc15e15-f285-4a9d-959b-0e4fbdd77b63/proxyip=xxxx` 设置socks5或http全局出站,karing,nekobox一样设置


## 许可证

GPL 2.0
