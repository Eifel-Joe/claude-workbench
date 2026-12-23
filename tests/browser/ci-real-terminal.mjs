// CI only (needs Docker and the built image): the panel with the real ttyd and
// tmux behind it, at a phone's size. The other browser tests stand in for the
// terminal; here the text size has to reach tmux as a new number of columns and
// survive a reload (n58).
//
// Usage: node ci-real-terminal.mjs IMAGE
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import playwright from 'playwright';

const image = process.argv[2];
assert.ok(image, 'usage: ci-real-terminal.mjs IMAGE');
const name = 'wb-panel';
const url = 'http://127.0.0.1:7680/';
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const tmuxColumns = () => Number(docker('exec', name, 'tmux', 'display-message', '-p', '-t', 'claude', '#{window_width}'));

async function until(what, check, seconds = 30) {
    let last;
    for (let i = 0; i < seconds * 4; i++) {
        try {
            last = await check();
            if (last) return last;
        } catch (err) {
            last = err;
        }
        await sleep(250);
    }
    throw new Error(`${what}: not within ${seconds} s, last: ${last}`);
}

// Without a Supervisor the browser comes from the gateway of Docker's network,
// which the panel refuses unless told otherwise (ingress-guard.js).
docker('run', '-d', '--name', name, '-e', 'DEV_ALLOW_ANY_CLIENT=1', '-p', '127.0.0.1:7680:7680', image);
try {
    await until('the panel', async () => (await fetch(`${url}health`)).ok, 180);
    await until('ttyd', () => docker('exec', name, 'pgrep', '-x', 'ttyd'), 60);

    // One after the other: all browsers share the tmux session and its width.
    for (const engine of ['chromium', 'webkit']) {
        const browser = await playwright[engine].launch();
        try {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
            const page = await context.newPage();
            page.on('dialog', dialog => dialog.accept()); // ttyd's "leave this page?"
            // Fitted again before looking: ttyd fits once with xterm.js's first
            // renderer and then loads another one with narrower characters, so
            // the columns would depend on when one asks.
            const terminal = () => page.evaluate(() => {
                const term = document.getElementById('terminal-frame').contentWindow?.term;
                if (!term || !term.__claudeClipboard) return null;
                term.fit();
                return { size: term.options.fontSize, cols: term.cols };
            });
            // The terminal, once tmux has the same width.
            // Twice the same, or the first renderer might still be the one asked.
            const settled = async (what, size) => {
                let last = 0;
                return until(`${engine}: ${what}`, async () => {
                    const now = await terminal();
                    if (!now || now.size !== size || now.cols !== tmuxColumns()) return null;
                    const same = now.cols === last;
                    last = now.cols;
                    if (!same) await sleep(1000);
                    return same ? now : null;
                });
            };

            await page.goto(url);
            const start = await settled('the terminal at 13 px', 13);
            assert.ok(start.cols >= 40 && start.cols < 64, `${engine}: ${start.cols} columns at a phone's width`);

            await page.locator('#text-size-btn').tap();
            for (let i = 0; i < 3; i++) await page.locator('#text-size-larger').tap();
            const larger = await settled('tmux after A+', 16);
            assert.ok(larger.cols < start.cols, `${engine}: ${start.cols} -> ${larger.cols} columns`);

            await page.reload();
            const reloaded = await settled('after a reload', 16);
            assert.equal(reloaded.cols, larger.cols, engine);

            await page.locator('#text-size-btn').tap();
            await page.locator('#text-size-value').tap();
            const reset = await settled('after the reset', 13);
            assert.equal(reset.cols, start.cols, engine);
            console.log(`PASS ${engine}: ${start.cols} columns at 13 px, ${larger.cols} at 16 px, in tmux too`);
        } finally {
            await browser.close();
        }
    }
} catch (err) {
    console.error(execFileSync('docker', ['logs', name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));
    throw err;
} finally {
    docker('rm', '-f', name);
}
