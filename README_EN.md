<div align="center">

# Workers & Snippets deploy VLESS + trojan

[中文](README.md) | **English**

Telegram Discussion & Feedback Group: https://t.me/eooceu

High-performance VLESS+trojan proxy service based on Cloudflare Workers

</div>

## Features

- 🚀 High-performance proxy based on Cloudflare Workers
- 🌐 Support vless + trojan
- 🔐 Password-protected homepage access
- 📱 Support for multiple clients (v2rayN, shadowrocket, loon, karing, clash, sing-box, Surge, etc.)
- 🌐 Automatic failover and load balancing
- 📊 Real-time connection testing and status monitoring
- 🎨 Modern responsive interface

## Build obfuscated scripts

Run these commands at the repository root with Node.js 24.

```sh
npm ci
npm run build
```

After Terser compresses the code and renames internal identifiers, the [build script](scripts/build.mjs) uses Unicode escapes for terms such as `proxy`, `Surge`, `VLESS` and `Trojan` in any letter case. This affects only the five generated JavaScript files under `dist/`. Environment variable names, subscription links, client profiles and page text retain their original values at runtime.

The build preserves the directory structure and produces no source maps. Run `npm test` to exercise the HTTP routes in both source and built scripts and check keyword escaping in the output.

- **Main Worker** — Deploy `dist/_worker.js` and configure `UUID` and `PASSWORD` as [Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/). If you used the old public defaults, rotate them and update your clients.
- **Standalone scripts** — Choose `dist/snippets.js`, `dist/trojan.js`, `dist/shadowsocks.js` or `dist/xhttp/xhttp.js`. Replace the single `REPLACE_WITH_UUID` in the deployment editor with a random lowercase UUID. Generate one locally with `node -p "crypto.randomUUID()"`.

Obfuscation cannot protect credentials embedded in a script. Keep configured files and subscription URLs private. Each build overwrites the generated scripts in `dist/`, which Git ignores.

## Environment Variables

### Required Variables

| Variable | Description | Default | Example |
|----------|-------------|---------|---------|
| `PASSWORD` | Required for dashboard login | None | A unique strong password |
| `UUID` / `uuid` | Node UUID. Only `/health` is available if the UUID is missing or malformed. | None | A random lowercase UUID |

### Optional Variables

| Variable | Description | Default | Example |
|----------|-------------|---------|---------|
| `PROXYIP` / `proxyip` / `proxyIP` | Proxy server IP list | `ProxyIP.CMLiussss.net` | `ip1,ip2,ip3` |
| `SUB_PATH` / `subpath` | Subscription path | Current UUID | `sub` |
| `DISABLE_TOP50` | Set to `true` to skip the remote list and keep only the main Worker's original endpoints | `false` | `true` |
| `DISABLE_TROJAN` / `CLOSE_TROJAN` | disable trojan, set true disable, false enble | `false` | Default setting enabled|

## Deployment Steps

### Method 1: Via Cloudflare Dashboard

1. **Login to Cloudflare Dashboard**
   - Visit [Cloudflare Dashboard](https://dash.cloudflare.com/)
   - Login to your account

2. **Create Worker**
   - Click "Workers & Pages"
   - Click "Create application"
   - Select "Create Worker"
   - Enter Worker name (avoid keywords like vless, proxy, etc., recommend using default)

3. **Upload Code**
   - Copy the contents of `dist/_worker.js` into the editor
   - Click "Deploy" in the top right corner

4. **Configure Environment Variables**
   - Find "Settings" → "Variables" in Worker settings
   - Add `PASSWORD` and `UUID` as separate secrets
   - Click "Save"

5. **Bind and verify the custom domain**
   - In your Worker, go to Settings → Domains & Routes → Add → [Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) and enter an unused subdomain. Cloudflare creates the DNS record.
   - Open `https://your.domain/health`. Once it returns `{"ok":true}`, visit the homepage and sign in.
   - For [522](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-522/), compare the same `/health` path on the `workers.dev` URL if enabled. If that works, confirm the custom domain points to this Worker and check for higher-priority routes to other Workers.
   - For [1101](https://developers.cloudflare.com/workers/observability/errors/), look up the failed request under [Observability](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) in your Worker. Redact subscription URLs and credentials before sharing logs.

## Surge subscriptions

Copy the **Surge 订阅** link from the subscription page and install the profile from its URL in Surge. The script generates the managed profile locally with a 24-hour update interval. LAN traffic goes directly. The `Cloudflare` group selects a proxy automatically and lets you switch manually.

| Script | Subscription URL |
|--------|------------------|
| `_worker.js` | `https://your.domain/<SUB_PATH>?format=surge` (defaults to the UUID) |
| `snippets.js`, `trojan.js`, `xhttp/xhttp.js` | `https://your.domain/sub/<UUID>?format=surge` (use the custom subscription path for Trojan if set) |

To keep your own rules, change `format=surge` to `format=surge-list` and use the URL as a group's `policy-path`. The standard subscription URL detects Surge and still defaults to Base64 for other clients. Keep subscription URLs private.

The main Worker keeps the names and order of the 10 original endpoints in Surge and Base64 subscriptions. It then appends valid entries from every region in the [Top 50](https://raw.githubusercontent.com/LancelotRar/best-cf-ips/main/best-cf-ip-scanned-top50.txt) in ranking order, skipping duplicate IP and port pairs. With 50 unique additions and both protocols enabled, you get 60 VLESS and 60 Trojan entries. After deploying the update, refresh your existing subscription URL.

Region labels such as `SG-Top01` come from the ranking and do not guarantee an exit location. The list leaves `PROXYIP` unchanged. The Worker requests only the public file without forwarding your subscription URL or credentials. If the request fails, exceeds three seconds or yields no valid entries, the Worker returns the original nodes.

[VLESS](https://manual.nssurge.com/policies/vless.html), including XHTTP, requires Surge iOS 6.0+ or Mac 6.12+. Keep [Trojan](https://manual.nssurge.com/policies/trojan.html) enabled on the main Worker for older clients. The separate `shadowsocks.js` uses a WebSocket plugin and has no Surge subscription.

## License

GPL 2.0
