// CI only (needs Docker and the built image): the panel with the real ttyd and
// tmux behind it, at a phone's size. The other browser tests stand in for the
// terminal; here the text size has to reach tmux as a new number of columns and
// survive a reload (n58). Then with the image's real Claude Code, answered by
// fake-claude-api.mjs: the text field sends whole messages and confirms no menu
// (n81), and holding ^C leads to the session picker (n80). These depend on what
// Claude Code shows, so a new release can break them - that is what they are for.
//
// Usage: node ci-real-terminal.mjs IMAGE
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import playwright from 'playwright';

const image = process.argv[2];
assert.ok(image, 'usage: ci-real-terminal.mjs IMAGE');
const name = 'wb-panel';
const url = 'http://127.0.0.1:7680/';
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const tmuxColumns = () => Number(docker('exec', name, 'tmux', 'display-message', '-p', '-t', 'claude', '#{window_width}'));

const paneText = () => docker('exec', name, 'tmux', 'capture-pane', '-p', '-t', 'claude');
const sentToClaude = () => JSON.parse(docker('exec', name, 'curl', '-s', 'http://127.0.0.1:8899/sent'));

// Claude Code in the app's own tmux session, as at the app's start: when it ends,
// the session picker follows. With a made-up key and the stand-in for the API.
const FAKE_KEY = 'sk-ant-api03-fake-key-for-this-test-000000000000';
function prepareClaude() {
    docker('cp', fileURLToPath(new URL('fake-claude-api.mjs', import.meta.url)), `${name}:/tmp/fake-claude-api.mjs`);
    docker('exec', '-d', name, 'node', '/tmp/fake-claude-api.mjs', '8899');
    const config = JSON.stringify({
        hasCompletedOnboarding: true, lastOnboardingVersion: '9.9.9', theme: 'dark',
        customApiKeyResponses: { approved: [FAKE_KEY.slice(-20)], rejected: [] },
        projects: { '/tmp/work': { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true } }
    });
    docker('exec', name, 'sh', '-c', `mkdir -p /tmp/work /tmp/cfg && printf '%s' '${config}' > /tmp/cfg/.claude.json`);
}
async function startClaude() {
    const env = { CLAUDE_CONFIG_DIR: '/tmp/cfg', ANTHROPIC_API_KEY: FAKE_KEY, ANTHROPIC_BASE_URL: 'http://127.0.0.1:8899',
        DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };
    docker('exec', name, 'tmux', 'respawn-pane', '-k', '-t', 'claude', '-c', '/tmp/work',
        ...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
        '/usr/local/bin/claude --permission-mode default; /usr/local/bin/claude-session-picker');
    await until('Claude\'s prompt', () => /^❯/m.test(paneText()), 60);
    await sleep(2500); // it draws the prompt before it takes keys
}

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
    prepareClaude();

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

            await startClaude();
            const field = page.locator('#compose-text');
            const hint = page.locator('#key-hint');
            const emptied = (what) => until(`${engine}: ${what} left the field`, async () => await field.inputValue() === '', 10);
            const answers = (count) => until(`${engine}: answer ${count}`,
                () => paneText().split('Reply done.').length - 1 === count);
            await page.locator('#compose-toggle').tap();

            // Two lines are one message, and the same short answer goes out twice.
            const messages = ['eins\nzwei', 'ja', 'ja'];
            for (const [i, message] of messages.entries()) {
                await field.fill(message);
                await page.locator('#compose-send').tap();
                await emptied(message);
                await answers(i + 1);
            }
            assert.deepEqual(sentToClaude(), messages, engine);

            // As low as with a phone's keyboard open. Claude then shows only a
            // part of a longer text, which must do.
            const long = 'Schau dir bitte die Heizung im Keller genau an und sag mir, warum sie nachts so oft '
                + 'anspringt, obwohl die Temperatur im Speicher noch hoch genug ist. Danach die Pumpe.';
            await page.setViewportSize({ width: 390, height: 300 });
            await sleep(1500);
            await field.fill(long);
            await page.locator('#compose-send').tap();
            await emptied('a long text in a low terminal');
            messages.push(long);
            await until(`${engine}: the long text`, () => sentToClaude().length === messages.length);
            assert.deepEqual(sentToClaude(), messages, engine);
            await page.setViewportSize({ width: 390, height: 844 });
            await sleep(1500);

            // Claude's menu is open: Enter would pick a model.
            await field.fill('/model');
            await page.locator('#compose-send').tap();
            await emptied('/model');
            const menuOpen = () => /1\. Default/.test(paneText());
            await until(`${engine}: the menu`, menuOpen);
            await field.fill('Wie warm ist es');
            await page.locator('#compose-send').tap();
            await until(`${engine}: the message that nothing was sent`, async () => /^Not sent/.test(await hint.textContent()), 10);
            assert.equal(menuOpen(), true, `${engine}: the menu is still open`);
            assert.equal(await field.inputValue(), 'Wie warm ist es', engine);
            assert.deepEqual(sentToClaude(), messages, engine);
            await page.locator('[data-key="esc"]').tap();
            await until(`${engine}: Esc closes the menu`, () => !menuOpen());
            await sleep(1000);

            // Holding ^C: Claude is gone, and nothing reached the picker after it.
            const key = await page.locator('[data-key="ctrl-c"]').boundingBox();
            await page.mouse.move(key.x + key.width / 2, key.y + key.height / 2);
            await page.mouse.down();
            await sleep(2000);
            await page.mouse.up();
            const pickerShown = () => /Session Picker/.test(paneText());
            await until(`${engine}: the session picker`, pickerShown);
            await sleep(3000);
            assert.equal(pickerShown(), true, `${engine}: the picker is still there`);
            console.log(`PASS ${engine}: text field and holding ^C with the real Claude Code`);
        } finally {
            await browser.close();
        }
    }
} catch (err) {
    try { console.error(paneText()); } catch { /* the container did not get that far */ }
    console.error(execFileSync('docker', ['logs', name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));
    throw err;
} finally {
    docker('rm', '-f', name);
}
