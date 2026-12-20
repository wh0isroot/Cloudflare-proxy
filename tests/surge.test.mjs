import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Only exercise HTTP routes. Node has no cloudflare:sockets module.
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === 'cloudflare:sockets') {
            return { url: 'data:text/javascript,export function connect(){throw Error("Unexpected socket")}', shortCircuit: true };
        }
        return nextResolve(specifier, context);
    },
});

const origin = 'https://edge.example';
const id = '2c25e101-12d7-4c58-9d1a-ac62797d0807';
const env = { UUID: id, SUB_PATH: 'private/link', PASSWORD: 'demo-password' };
const requirement = '#!REQUIREMENT CORE_VERSION>=6012000 ';
const dist = process.argv.includes('--dist');
const root = new URL(dist ? '../dist/' : '../', import.meta.url);

// Keep tests offline and independent of the live ranking.
test.beforeEach(t => {
    t.mock.method(globalThis, 'fetch', async () => new Response(''));
});

async function load(file, cdns, configure = true) {
    let source = await readFile(new URL(file, root), 'utf8');
    if (dist) {
        assert.doesNotMatch(source, /proxy|proxies|surge|vless|trojan|socks|xhttp|clash|sing-?box|v2ray|代理|订阅|节点/i,
            file + ' contains an unescaped keyword');
    }
    if (file !== '_worker.js') {
        assert.equal(source.split('REPLACE_WITH_UUID').length, 2, file + ' needs one UUID placeholder');
        if (configure) source = source.replace('REPLACE_WITH_UUID', id);
    }
    if (file !== '_worker.js') assert.ok(Buffer.byteLength(source) <= 32 * 1024, file + ' exceeds the Snippets limit');
    if (cdns) source = source.replace(/let cfip\s*=\s*\[[\s\S]*?\];/, 'let cfip = ' + JSON.stringify(cdns) + ';');
    const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    return (path, bindings = env, agent = 'test') =>
        worker.fetch(new Request(origin + path, { headers: { 'User-Agent': agent } }), bindings);
}

function policies(profile) {
    return profile.split('[Proxy]\n')[1].split('\n\n[Proxy Group]')[0].split('\n');
}

test('Worker requires a UUID for subscriptions and a password for the dashboard', async () => {
    const get = await load('_worker.js');
    assert.equal((await get('/private/link', { SUB_PATH: 'private/link' })).status, 503);
    assert.equal((await get('/?password=123456', { UUID: id })).status, 503);
    assert.equal((await get('/health', {})).status, 200);
});

test('Unconfigured standalone scripts do not serve subscriptions', async () => {
    for (const file of ['snippets.js', 'trojan.js', 'shadowsocks.js', 'xhttp/xhttp.js']) {
        const get = await load(file, null, false);
        assert.equal((await get('/sub/REPLACE_WITH_UUID')).status, 503, file);
    }
});

test('Shadowsocks uses the configured UUID for its subscription and path', async () => {
    const get = await load('shadowsocks.js');
    const response = await get('/sub/' + id);
    assert.equal(response.status, 200);
    const links = Buffer.from(await response.text(), 'base64').toString();
    assert.ok(links.startsWith('ss://' + btoa('none:' + id) + '@'));
    assert.ok(links.includes('path%3D/' + id + '/'));
});

for (const [file, types] of [
    ['_worker.js', ['vless', 'trojan']],
    ['snippets.js', ['vless']],
    ['trojan.js', ['trojan']],
    ['xhttp/xhttp.js', ['vless']],
]) {
    const main = file === '_worker.js';
    const path = main ? '/' + env.SUB_PATH : '/sub/' + id;
    const link = path + '?format=surge';
    test(file + ' exposes an updatable profile and an equivalent policy list', async () => {
        const get = await load(file);
        const page = await (await get(main ? '/?password=' + env.PASSWORD : '/' + id)).text();
        assert.ok(page.includes(origin + link));
        assert.match(page, /Surge/);
        const response = await get(link + '&password=unused');
        assert.equal(response.status, 200);
        assert.match(response.headers.get('content-type'), /text\/plain; charset=utf-8/i);
        assert.match(response.headers.get('cache-control'), /no-store/);
        const profile = await response.text();
        assert.equal(profile.split('\n')[0], `#!MANAGED-CONFIG ${origin}${link} interval=86400`);
        assert.match(profile, /\[General\]/);
        assert.match(profile, /Cloudflare = select, Auto, include-all-proxies=true/);
        assert.match(profile, /\[Rule\]\nRULE-SET,LAN,DIRECT,no-resolve\nFINAL,Cloudflare\s*$/);
        assert.doesNotMatch(profile, /unused|demo-password|skip-cert-verify=true|:\/\/sub(link)?\./);
        const lines = policies(profile);
        const list = await (await get(path + '?format=surge-list')).text();
        assert.equal(list, lines.join('\n').replaceAll(requirement, ''));
        const names = new Set();
        for (const line of lines) {
            const [name, spec] = line.replace(requirement, '').split(' = ');
            const [type, server, port, ...fields] = spec.split(', ');
            assert.ok(types.includes(type));
            assert.ok(server && Number(port) > 0);
            assert.ok(fields.includes('sni=edge.example'));
            assert.ok(fields.includes((type === 'vless' ? 'username=' : 'password=') + id));
            assert.equal(line.startsWith(requirement), main && type === 'vless');
            if (type === 'vless') assert.ok(fields.includes('tls=true'));
            if (file === 'xhttp/xhttp.js') {
                assert.match(spec, /xhttp=true, xhttp-mode=stream-one, xhttp-host=edge.example, xhttp-path=\/$/);
            } else {
                assert.match(spec, /ws=true, ws-path=\/\?ed=2560, ws-headers=Host:edge.example$/);
            }
            names.add(name);
        }
        assert.equal(names.size, lines.length);
        const raw = await (await get(path)).text();
        const links = Buffer.from(raw, 'base64').toString().split('\n');
        assert.equal(links.length, lines.length);
        for (const type of types) assert.ok(links.some(uri => uri.startsWith(type + '://' + id + '@')));
        for (const [i, uri] of links.entries()) {
            const node = new URL(uri);
            assert.ok(lines[i].includes(` = ${node.protocol.slice(0, -1)}, ${node.hostname}, ${node.port},`));
        }
        assert.equal(await (await get(path, env, 'Surge/3820')).text(), profile);
        assert.equal(await (await get(path + '?surge')).text(), profile);
        assert.equal(await (await get(path + '?format=base64', env, 'Surge/3820')).text(), raw);
        assert.notEqual((await get('/wrong?format=surge')).status, 200);
    });

    if (file !== 'xhttp/xhttp.js') {
        test(file + ' handles repeated labels, IPv6 and custom ports', async () => {
            const get = await load(file, ['cdn.example#香港', '[2001:db8::1]:8443#香港', '192.0.2.1:2053', '[2001:db8::2]#A,=;\n[Rule]']);
            const lines = policies(await (await get(link)).text());
            assert.equal(lines.length, types.length * 4);
            assert.equal(new Set(lines.map(line => line.split(' = ')[0])).size, lines.length);
            assert.match(lines[0], /香港.* = \w+, cdn.example, 443,/);
            assert.match(lines[1], /香港.* = \w+, 2001:db8::1, 8443,/);
            assert.match(lines[2], /, 192.0.2.1, 2053,/);
            assert.match(lines[3], /, 2001:db8::2, 443,/);
        });
    }
}

test('Top 50 appends all regions after the original policies in every subscription format', async () => {
    const get = await load('_worker.js');
    const path = '/' + env.SUB_PATH;
    const original = await (await get(path + '?format=surge-list', { ...env, DISABLE_TOP50: 'true' })).text();
    assert.equal(original.split('\n').length, 20);
    await get('/health');
    await get('/?password=' + env.PASSWORD);
    await get('/wrong?format=surge');
    assert.equal(fetch.mock.callCount(), 0);

    const feed = Array.from({ length: 50 }, (_, i) =>
        '104.18.1.' + (i + 1) + ':443#' + (i < 29 ? 'SG 🇸🇬' : 'US 🇺🇸'));
    fetch.mock.mockImplementation(async () => new Response('# ranking\r\n' + feed.join('\r\n')));
    const profile = await (await get(path + '?format=surge&password=unused')).text();
    const [source, init] = fetch.mock.calls[0].arguments;
    assert.equal(source, 'https://raw.githubusercontent.com/LancelotRar/best-cf-ips/main/best-cf-ip-scanned-top50.txt');
    assert.equal(init.headers, undefined);
    assert.equal(init.redirect, 'manual');
    assert.ok(init.signal instanceof AbortSignal);

    const list = await (await get(path + '?format=surge-list')).text();
    assert.equal(policies(profile).join('\n').replaceAll(requirement, ''), list);
    const lines = list.split('\n');
    assert.equal(lines.length, 120);
    assert.equal(lines.slice(0, 20).join('\n'), original);
    assert.equal(new Set(lines.map(line => line.split(' = ')[0])).size, 120);
    assert.match(lines[20], /^11 SG-Top01-vless = vless, 104\.18\.1\.1, 443,/);
    assert.match(lines[49], /^40 US-Top30-vless = vless, 104\.18\.1\.30, 443,/);
    assert.match(lines[119], /^60 US-Top50-trojan = trojan, 104\.18\.1\.50, 443,/);
    const raw = Buffer.from(await (await get(path)).text(), 'base64').toString().split('\n');
    assert.equal(raw.length, 120);
    assert.equal(new Set(raw.slice(20).map(uri => new URL(uri).hash)).size, 100);
    for (const [i, uri] of raw.entries()) {
        const entry = new URL(uri);
        assert.ok(lines[i].includes(' = ' + entry.protocol.slice(0, -1) + ', ' + entry.hostname + ', ' + entry.port + ','));
    }
    const onlyVless = await (await get(path + '?format=surge-list', { ...env, DISABLE_TROJAN: true })).text();
    assert.equal(onlyVless.split('\n').length, 60);
    assert.doesNotMatch(onlyVless, /trojan/);
});

test('Top 50 deduplicates host and port, rejects unsafe rows and caps the list', async () => {
    const get = await load('_worker.js', ['104.18.1.1#US']);
    const path = '/' + env.SUB_PATH + '?format=surge-list';
    const rows = [
        '104.18.1.1:443#US', '104.18.1.1:8443#jp 🇯🇵', '104.18.1.1:8443#SG',
        '300.0.0.1:443#NL', '127.0.0.1:443#US', '10.1.2.3:443#US', '169.254.169.254:80#NL',
        '192.168.1.1:443#US', '172.16.0.5:443#US', '104.18.0.1:65536#NL', '104.18.0.2:0#NL',
        'host.example:443#SG', '104.18.1.3:443#NL injected words', '[Rule]', 'FINAL,DIRECT',
    ];
    const options = { ...env, DISABLE_TROJAN: 'true' };
    fetch.mock.mockImplementation(async () => new Response(rows.join('\n')));
    const list = await (await get(path, options)).text();
    assert.equal(list.split('\n').length, 3);
    assert.match(list, /JP-Top01-vless = vless, 104\.18\.1\.1, 8443,/);
    assert.match(list, /NL-Top02-vless = vless, 104\.18\.1\.3, 443,/);
    assert.doesNotMatch(list, /injected|Rule|FINAL|DIRECT/);
    rows.push(...Array.from({ length: 60 }, (_, i) => '104.17.1.' + (i + 1) + ':443#DE'));
    assert.equal((await (await get(path, options)).text()).split('\n').length, 51);
});

test('Worker retains the original subscription when the feed is unavailable or invalid', async () => {
    const get = await load('_worker.js');
    const path = '/' + env.SUB_PATH + '?format=surge';
    const original = await (await get(path, { ...env, DISABLE_TOP50: true })).text();
    for (const result of [
        () => { throw new Error('offline'); },
        () => new Response('104.18.1.1:443#US', { status: 503 }),
        () => new Response('104.18.1.1:443#US\n' + 'x'.repeat(16384)),
        () => new Response('<html>error</html>'),
    ]) {
        fetch.mock.mockImplementation(result);
        assert.equal(await (await get(path)).text(), original);
    }
});

test('Worker health and login pages do not depend on proxy initialization', async () => {
    const get = await load('_worker.js');
    const health = await get('/health', { get PROXYIP() { throw Error('Unexpected proxy config access'); } });
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });
    assert.equal(health.headers.get('cache-control'), 'no-store');

    let secretReads = 0;
    const bindings = { ...env, get SECRET() { secretReads++; return id; } };
    assert.match(await (await get('/', bindings)).text(), /Cloudflare Service - 登录/);
    assert.match(await (await get('/?password=wrong', bindings)).text(), /密码错误/);
    assert.equal(secretReads, 0);
    assert.match(await (await get('/?bridge=invalid', bindings)).text(), /Cloudflare Service - 登录/);
    assert.match(await (await get('/?password=' + env.PASSWORD, bindings)).text(), /Surge 订阅/);
    assert.doesNotMatch(await (await get('/?password=' + env.PASSWORD, {})).text(), /Surge 订阅/);
});

test('Worker respects credentials, subscription paths and Trojan flags per request', async () => {
    const get = await load('_worker.js');
    assert.doesNotMatch(await (await get('/?password=wrong')).text(), /format=surge/);
    assert.equal((await get('/' + id + '?format=surge')).status, 404);
    for (const options of [{ DISABLE_TROJAN: 'true' }, { CLOSE_TROJAN: true }]) {
        const bindings = { uuid: id, ...options };
        const profile = await (await get('/' + id + '?format=surge', bindings)).text();
        assert.match(profile, / = vless,/);
        assert.doesNotMatch(profile, /trojan|REQUIREMENT/);
        const raw = await (await get('/' + id, bindings)).text();
        assert.doesNotMatch(Buffer.from(raw, 'base64').toString(), /trojan:/);
    }
    const mixed = await (await get('/new?format=surge', { UUID: id, subpath: 'new', DISABLE_TROJAN: 'false' })).text();
    assert.match(mixed, / = trojan,/);
    assert.match(mixed, / = vless,/);
});

test('XHTTP retains only supported query parameters and rejects invalid SNI', async () => {
    const get = await load('xhttp/xhttp.js');
    const path = '/sub/' + id + '?format=surge';
    const custom = path + '&sni=alt.example&proxyip=relay.example%3A8443';
    const profile = await (await get(custom + '&unused=secret')).text();
    assert.ok(profile.startsWith('#!MANAGED-CONFIG ' + origin + custom + ' '));
    assert.match(profile, /sni=alt.example, .*xhttp-path=\/\?proxyip=relay.example%3A8443/);
    assert.equal((await get(path + '&sni=bad%0A%5BRule%5D')).status, 400);
});
