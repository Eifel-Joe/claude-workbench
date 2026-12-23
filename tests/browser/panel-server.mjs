// The panel's real index.html and scripts for the browser tests, with made-up
// answers behind them:
//   url         the panel on its own
//   outerUrl    the panel as Home Assistant shows it: an iframe below a header
//   foreignUrl  the same, but the outer page has another origin
// The outer page has its own visualViewport object, because no browser under
// test opens a real on-screen keyboard: window.keyboard(height, more) sets what
// iOS would report, window.keyboard(null) closes it, window.outerListeners says
// who listens. ?top=N moves the panel down, as in a dashboard.
import http from 'node:http';
import { readFile } from 'node:fs/promises';

const publicDir = new URL('../../claude-workbench/image-service/public/', import.meta.url);

const outerPage = (panelUrl, top) => `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>html, body { margin: 0; height: 100%; overflow: hidden }
iframe { position: absolute; top: ${top}px; left: 0; width: 100%; height: calc(100% - ${top}px); border: 0 }</style>
<script>
window.outerListeners = [];
const viewport = { scale: 1, offsetTop: 0, forced: null,
    get height() { return this.forced === null ? window.innerHeight : this.forced; },
    addEventListener(type, fn) { outerListeners.push([type, fn]); },
    removeEventListener(type, fn) {
        const at = outerListeners.findIndex(([t, f]) => t === type && f === fn);
        if (at !== -1) outerListeners.splice(at, 1);
    } };
Object.defineProperty(window, 'visualViewport', { value: viewport });
window.keyboard = (height, more) => {
    Object.assign(viewport, { scale: 1, offsetTop: 0, forced: height }, more);
    for (const [type, fn] of [...outerListeners]) if (type === 'resize') fn(new Event('resize'));
};
window.addPanel = () => {
    const frame = document.createElement('iframe');
    frame.id = 'panel';
    frame.src = ${JSON.stringify(panelUrl)};
    document.body.append(frame);
};
</script>
<body><script>addPanel()</script></body>`;

// What the panel uses of ttyd's terminal. Its size follows the window and the
// font size, as with the real one (tests/browser/ci-real-terminal.mjs has that).
// `sent` has what went in: [data, true] for keys, [text, 'paste'] for pastes. A
// paste shows on the screen, unless the test sets window.echo = false.
const terminalPage = `<!doctype html><meta name="viewport" content="width=device-width">
<style>html, body { margin: 0; height: 100% }</style>
<div id="terminal" style="height:100%"><textarea style="position:absolute;opacity:0;font-size:16px"></textarea></div>
<script>
window.sent = [];
window.lines = ['> '];
const element = document.getElementById('terminal');
window.term = {
    element, textarea: document.querySelector('textarea'), options: { fontSize: 13 }, modes: {},
    fits: 0, cols: 80, rows: 24,
    fit() {
        this.fits++;
        this.cols = Math.floor(innerWidth / (this.options.fontSize * 0.6));
        this.rows = Math.floor(innerHeight / (this.options.fontSize * 1.2));
    },
    buffer: { active: { get length() { return lines.length; }, baseY: 0, viewportY: 0,
        getLine(y) {
            const text = lines[y];
            return text === undefined ? undefined : { isWrapped: false, translateToString: () => text, length: text.length,
                getCell: x => ({ getChars: () => text[x], getFgColorMode: () => 0, getFgColor: () => -1, isDim: () => 0 }) };
        } } },
    parser: { registerOscHandler() {} },
    onSelectionChange() {}, getSelection() { return ''; }, scrollToBottom() {}, registerLinkProvider() {},
    focus() { this.textarea.focus(); },
    input(data, user) {
        sent.push([data, user]);
        if (data === '\\r') lines.push('> ');
    },
    paste(text) {
        sent.push([text, 'paste']);
        if (window.echo !== false) lines.push(...text.split('\\n'));
    }
};
term.fit();
addEventListener('resize', () => term.fit());
</script>`;

export async function startPanel() {
    const answers = {
        config: { ttydPort: 1, uploadDir: '/x', version: '3.6.8' },
        autoContinue: { enabled: false, scheduled: [] }
    };
    let panelUrl;
    const handler = async (req, res) => {
        const { pathname, searchParams } = new URL(req.url, 'http://localhost');
        const send = (type, body) => { res.setHeader('Content-Type', type); res.end(body); };
        if (pathname === '/config') return send('application/json', JSON.stringify(answers.config));
        if (pathname === '/auto-continue') return send('application/json', JSON.stringify(answers.autoContinue));
        if (pathname === '/terminal/') return send('text/html', terminalPage);
        if (pathname === '/outer') return send('text/html', outerPage(panelUrl, Number(searchParams.get('top') || 56)));
        if (pathname === '/') return send('text/html', await readFile(new URL('index.html', publicDir)));
        if (/^\/[a-z-]+\.js$/.test(pathname)) {
            const script = await readFile(new URL(pathname.slice(1), publicDir)).catch(() => null);
            if (script) return send('text/javascript', script);
        }
        res.statusCode = 404;
        res.end();
    };
    const servers = [http.createServer(handler), http.createServer(handler)];
    const [own, foreign] = await Promise.all(servers.map(server => new Promise(resolve => {
        server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
    })));
    panelUrl = `${own}/`;
    return {
        url: panelUrl,
        outerUrl: `${own}/outer`,
        foreignUrl: `${foreign}/outer`,
        answers,
        close: () => Promise.all(servers.map(server => new Promise(resolve => {
            server.close(resolve);
            server.closeAllConnections();
        })))
    };
}

// Runs test(engine) for Chromium and WebKit at the same time. ENGINES narrows it.
export async function withEngines(playwright, test) {
    const names = (process.env.ENGINES || 'chromium,webkit').split(',');
    const results = await Promise.allSettled(names.map(async name => {
        const browser = await playwright[name].launch();
        try {
            await test(browser, name);
        } finally {
            await browser.close();
        }
    }));
    const failed = results.filter(result => result.status === 'rejected');
    for (const { reason } of failed) console.error(reason);
    if (failed.length) process.exitCode = 1;
}
