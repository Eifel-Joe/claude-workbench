// The panel header at real widths, with the real index.html: the version is
// readable next to the title (p22), nothing runs off the screen, and phones
// (title hidden up to 700 px) look as before.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const publicDir = new URL('../../claude-workbench/image-service/public/', import.meta.url);
const files = { '/': 'index.html', '/terminal-clipboard.js': 'terminal-clipboard.js', '/workbench-ui.js': 'workbench-ui.js' };
let version = '3.6.7';
const server = http.createServer(async (req, res) => {
    const json = { '/config': { ttydPort: 1, uploadDir: '/x', version }, '/auto-continue': { enabled: false, scheduled: [] } }[req.url];
    if (json) {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(json));
    } else if (files[req.url]) {
        res.setHeader('Content-Type', req.url === '/' ? 'text/html' : 'text/javascript');
        res.end(await readFile(new URL(files[req.url], publicDir)));
    } else {
        res.setHeader('Content-Type', 'text/html');
        res.end('<!doctype html>');
    }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

// Runs in the page.
function measure() {
    const box = element => element.getBoundingClientRect();
    const title = document.getElementById('header-title');
    const label = document.getElementById('app-version');
    const buttons = [...document.querySelectorAll('#header .header-btn')].filter(button => box(button).width > 0);
    return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        height: box(document.getElementById('header')).height,
        titleShown: box(title).width > 0,
        versionReadable: box(label).width > 0 && box(label).right <= box(title).right,
        text: title.textContent,
        buttons: buttons.length,
        outside: buttons.filter(button => box(button).left < 0 || box(button).right > window.innerWidth).length
    };
}

try {
    for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',').map(name => ({ chromium, webkit })[name])) {
        const browser = await engine.launch();
        try {
            const page = await browser.newPage();
            // The second is about as wide as interface fonts get.
            for (const [shown, label, font] of [['3.6.7', ' 3.6.7', 'sans-serif'], ['3.6.7', ' 3.6.7', "Verdana, 'DejaVu Sans'"],
                ['', ' (local build)', 'sans-serif']]) {
                version = shown;
                for (const width of [320, 360, 390, 700, 701, 760, 820, 1280]) {
                    for (const withLink of [false, true]) {
                        const at = `${engine.name()} ${width}px, version '${shown}', ${font}, link button ${withLink}`;
                        await page.setViewportSize({ width, height: 700 });
                        await page.goto(`http://127.0.0.1:${server.address().port}/`);
                        // Fonts differ by system, the layout must not depend on them.
                        await page.addStyleTag({ content: `* { font-family: ${font} !important; }` });
                        await page.waitForFunction(() => document.getElementById('app-version').textContent !== '');
                        await page.waitForFunction(() => !document.querySelector('#auto-continue-btn .btn-short').textContent.includes('?'));
                        await page.evaluate(on => { document.getElementById('link-btn').style.display = on ? '' : 'none'; }, withLink);
                        const got = await page.evaluate(measure);
                        assert.equal(got.text, `Claude Workbench${label} - Voice & image support`, at);
                        assert.equal(got.buttons, withLink ? 5 : 4, at);
                        assert.equal(got.outside, 0, `${at}: button outside the screen`);
                        assert.ok(got.overflow <= 0, `${at}: ${got.overflow}px too wide`);
                        assert.ok(got.height <= 52, `${at}: header is ${got.height}px high`);
                        assert.equal(got.titleShown, width > 700, at);
                        // Just above 700 px the link button can leave less room
                        // than the version needs; it is only there with a link.
                        if (width > 700 && shown && (!withLink || width >= 760)) {
                            assert.ok(got.versionReadable, `${at}: version cut off`);
                        }
                    }
                }
            }
            console.log(`PASS ${engine.name()}: header with version at every width`);
        } finally {
            await browser.close();
        }
    }
} finally {
    await new Promise(resolve => server.close(resolve));
}
