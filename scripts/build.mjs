import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { minify_sync } from 'terser';

const root = new URL('../', import.meta.url);
const entries = ['_worker.js', 'snippets.js', 'trojan.js', 'shadowsocks.js', 'xhttp/xhttp.js'];
const scripts = /(<script\b[^>]*>)([\s\S]*?)(<\\?\/script>)/g;
const keywords = new RegExp([
    'webproxy', 'proxyip', 'proxy', 'proxies', 'surge',
    'vless', 'trojan', 'shadowsocks', 'socks5', 'socks', 'xhttp', 'websocket',
    'v2rayng', 'v2rayn', 'v2ray', 'flclash', 'clash', 'mihomo', 'sing-box', 'singbox',
    'shadowrocket', 'loon', 'karing', 'nekobox', 'telegram', '代理', '订阅', '节点',
].join('|'), 'gi');

// Run last so Terser cannot fold escapes back into text. Unicode escapes work
// in identifiers, ordinary templates, strings and regular expressions alike.
function escapeKeyword(word) {
    return word.replace(/[^-]/g, char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
}

// These scripts are inside HTML template literals. Keep the original quotes
// around interpolated links and the global names used by HTML event handlers.
function browserScript(_, open, body, close) {
    const { code } = minify_sync(body, {
        compress: false,
        mangle: true,
        format: { comments: false, quote_style: 3 },
    });
    return open + code + close;
}

for (const file of entries) {
    const source = await readFile(new URL(file, root), 'utf8');
    const { code } = minify_sync(source.replace(scripts, browserScript), {
        module: true,
        ecma: 2022,
        // Keep the editable CDN list separate. Never rename API properties.
        compress: { join_vars: false },
        mangle: { reserved: ['cfip'] },
        format: { comments: false },
        sourceMap: false,
    });
    const script = code.replace(keywords, escapeKeyword) + '\n';
    const output = new URL('dist/' + file, root);
    await mkdir(new URL('.', output), { recursive: true });
    await writeFile(output, script);
    console.log('dist/' + file, Buffer.byteLength(script), 'bytes');
}
