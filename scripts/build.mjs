import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { minify_sync } from 'terser';

const root = new URL('../', import.meta.url);
const entries = ['_worker.js', 'snippets.js', 'trojan.js', 'shadowsocks.js', 'xhttp/xhttp.js'];
const scripts = /(<script\b[^>]*>)([\s\S]*?)(<\\?\/script>)/g;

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
    const output = new URL('dist/' + file, root);
    await mkdir(new URL('.', output), { recursive: true });
    await writeFile(output, code + '\n');
    console.log('dist/' + file, Buffer.byteLength(code) + 1, 'bytes');
}
