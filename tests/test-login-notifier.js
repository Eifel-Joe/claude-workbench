#!/usr/bin/env node
'use strict';

/**
 * Claude's login link as a Home Assistant notification
 * (image-service/login-notifier.js), against a fake tmux screen, a fake
 * Supervisor and a fake credentials file. How a link is recognised is tested in
 * test-terminal-clipboard.js; the real thing in ci-boot-smoke.sh.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { createLoginNotifier, REQUEST_TIMEOUT_MS } = require(
    path.join(__dirname, '..', 'claude-workbench', 'image-service', 'login-notifier.js'));

const LINK = 'https://claude.ai/oauth/authorize?_8E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
const OTHER = 'https://claude.ai/oauth/authorize?_8dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const TOKEN = 'secret-token';
const screenWith = (link) => ['Use the url below to sign in', '', link, '', 'Paste code here >', ''].join('\n');

// One notifier with everything around it. `world` is what the test changes.
function setup(options = {}) {
    const world = {
        panes: [{ id: '%0', pid: 100, width: 100, screen: '$ ' }],
        claude: new Set([100]),
        login: null, // stat of the credentials file; null: no such file
        answer: () => ({ ok: true, status: 200 }),
        calls: [],
        tmuxCalls: 0,
        logs: []
    };
    const notifier = createLoginNotifier({
        enabled: true,
        token: TOKEN,
        credentialsFile: '/home/.claude/.credentials.json',
        tmux: async (args) => {
            world.tmuxCalls++;
            if (world.panes === null) throw new Error("can't find session: claude");
            if (args[0] === 'list-panes') {
                assert.deepEqual(args.slice(0, 5), ['list-panes', '-s', '-t', '=claude', '-F']);
                return world.panes.map((p) => `${p.id} ${p.pid} ${p.width}\n`).join('');
            }
            assert.equal(args[0], 'capture-pane');
            // The visible screen only, no scrollback.
            assert.ok(!args.includes('-S'));
            return world.panes.find((p) => p.id === args[args.indexOf('-t') + 1]).screen;
        },
        foreground: (pid) => world.claude.has(pid),
        stat: (file) => {
            assert.equal(file, '/home/.claude/.credentials.json');
            if (world.login === null) throw Object.assign(new Error('no such file'), { code: 'ENOENT' });
            if (world.login instanceof Error) throw world.login;
            return world.login;
        },
        fetch: async (url, init) => {
            const service = url.replace('http://supervisor/core/api/services/persistent_notification/', '');
            const body = JSON.parse(init.body);
            assert.equal(init.method, 'POST');
            assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
            assert.equal(body.notification_id, 'claude_workbench_login');
            world.calls.push({ service, body });
            return world.answer(service, init);
        },
        log: (line) => world.logs.push(line),
        ...options
    });
    world.poll = async (times = 1) => {
        let next;
        for (let i = 0; i < times; i++) next = await notifier.poll();
        return next;
    };
    world.show = (link) => { world.panes[0].screen = link ? screenWith(link) : '$ '; };
    // What was asked since the last look: 'dismiss', or the link posted.
    world.asked = () => world.calls.splice(0).map(({ service, body }) =>
        (service === 'create' ? body.message.match(/\]\((\S+)\)/)[1] : service));
    return world;
}

// A notifier past its first poll, which clears an old notification.
async function started(options) {
    const world = setup(options);
    await world.poll();
    assert.deepEqual(world.asked(), ['dismiss']);
    return world;
}

const login = (extra) => ({ ino: 1, size: 500, mtimeMs: 1000, ...extra });

test('a link is posted once, after it was read the same twice', async () => {
    const world = await started();
    world.show(LINK);
    assert.equal(await world.poll(), 2000, 'the second look comes soon');
    assert.deepEqual(world.asked(), []);
    assert.equal(await world.poll(), 5000);
    assert.equal(world.calls.length, 1);
    const { service, body } = world.calls[0];
    assert.equal(service, 'create');
    assert.equal(body.title, 'Claude Code login');
    assert.ok(body.message.includes(`[Open the Claude login page](${LINK})`));
    assert.ok(body.message.includes(`\`${LINK}\``));
    assert.match(body.message, /paste the code it shows into the Claude Workbench terminal/);
    world.asked();
    await world.poll(5);
    assert.deepEqual(world.asked(), []);
});

test('a screen that is still changing posts nothing', async () => {
    const world = await started();
    for (const link of [LINK, OTHER, LINK, OTHER]) {
        world.show(link);
        await world.poll();
    }
    assert.deepEqual(world.asked(), []);
    await world.poll();
    assert.deepEqual(world.asked(), [OTHER]);
});

test('a second login replaces the first link', async () => {
    const world = await started();
    world.show(LINK);
    await world.poll(2);
    world.show(OTHER);
    await world.poll(2);
    assert.deepEqual(world.asked(), [LINK, OTHER]);
    await world.poll(5);
    assert.deepEqual(world.asked(), []);
});

test('/login while logged in posts too; saving the new login removes the notification', async () => {
    const world = await started();
    world.login = login();
    world.show(LINK);
    await world.poll(4);
    assert.deepEqual(world.asked(), [LINK]);
    world.login = login({ mtimeMs: 2000 });
    await world.poll();
    assert.deepEqual(world.asked(), ['dismiss']);
    // The used link is still on screen: never again.
    await world.poll(5);
    assert.deepEqual(world.asked(), []);
    world.show(OTHER);
    await world.poll(2);
    assert.deepEqual(world.asked(), [OTHER]);
});

test('the first login creates the file; logging out does not count as a login', async () => {
    const world = await started();
    world.login = login();
    world.show(LINK);
    await world.poll(2);
    world.login = null;
    await world.poll(2);
    assert.deepEqual(world.asked(), [LINK]);
    world.login = Object.assign(new Error('denied'), { code: 'EACCES' });
    await world.poll();
    assert.deepEqual(world.asked(), []);
    world.login = login({ ino: 2 });
    await world.poll();
    assert.deepEqual(world.asked(), ['dismiss']);
});

test('an unreadable login file while posting is no login once it can be read again', async () => {
    const world = await started();
    world.login = Object.assign(new Error('denied'), { code: 'EACCES' });
    world.show(LINK);
    await world.poll(2);
    world.login = login();
    await world.poll(2);
    assert.deepEqual(world.asked(), [LINK]);
    world.login = login({ mtimeMs: 2000 });
    await world.poll();
    assert.deepEqual(world.asked(), ['dismiss']);
});

test('a link gone from the screen is taken back, but not after one odd look', async () => {
    const world = await started();
    world.show(LINK);
    await world.poll(2);
    world.show(null);
    await world.poll(2);
    world.show(LINK);
    await world.poll();
    assert.deepEqual(world.asked(), [LINK]);
    world.show(null);
    await world.poll(3);
    assert.deepEqual(world.asked(), ['dismiss']);
    await world.poll(3);
    assert.deepEqual(world.asked(), []);
    // Still the same waiting login (window switched, phone keyboard).
    world.show(LINK);
    await world.poll(2);
    assert.deepEqual(world.asked(), [LINK]);
});

test('Claude ended or the session gone: the notification goes', async () => {
    for (const end of [(w) => w.claude.clear(), (w) => { w.panes = null; }, (w) => { w.panes = []; }]) {
        const world = await started();
        world.show(LINK);
        await world.poll(2);
        end(world);
        await world.poll(3);
        assert.deepEqual(world.asked(), [LINK, 'dismiss']);
    }
});

test('a link counts only where Claude runs, in any window', async () => {
    const world = await started();
    world.claude.clear();
    world.show(LINK);
    await world.poll(3);
    assert.deepEqual(world.asked(), []);
    world.panes.push({ id: '%4', pid: 200, width: 100, screen: screenWith(OTHER) });
    world.claude.add(200);
    await world.poll(2);
    assert.deepEqual(world.asked(), [OTHER]);
});

test('the pane width is used to rebuild a wrapped link', async () => {
    const world = await started();
    world.panes[0].width = 46;
    world.panes[0].screen = ['', LINK.slice(0, 45), LINK.slice(45), '', 'Paste code here >', ''].join('\n');
    await world.poll(2);
    assert.deepEqual(world.asked(), [LINK]);
});

test('the old notification is cleared at start, even with the option off, and then nothing runs', async () => {
    const world = setup({ enabled: false });
    world.show(LINK);
    assert.equal(await world.poll(), null, 'null: do not come back');
    assert.deepEqual(world.asked(), ['dismiss']);
    assert.equal(world.tmuxCalls, 0);
});

test('switched off, clearing is repeated until it worked', async () => {
    const world = setup({ enabled: false });
    world.answer = () => ({ ok: false, status: 502 });
    assert.equal(await world.poll(), 5000);
    world.answer = () => ({ ok: true, status: 200 });
    assert.equal(await world.poll(), null);
    assert.deepEqual(world.asked(), ['dismiss', 'dismiss']);
});

test('without a Supervisor token nothing is asked', async () => {
    const world = setup({ token: '' });
    world.show(LINK);
    assert.equal(await world.poll(), null);
    assert.deepEqual([world.calls.length, world.tmuxCalls], [0, 0]);
});

test('Home Assistant still starting: posted later, one log line', async () => {
    const world = setup();
    world.answer = () => ({ ok: false, status: 502 });
    world.show(LINK);
    await world.poll(6);
    const failures = world.logs.filter((line) => /HTTP 502/.test(line));
    assert.equal(failures.length, 1, world.logs.join('\n'));
    world.asked();
    world.answer = () => ({ ok: true, status: 200 });
    await world.poll();
    // The new one replaces what the failed clearing left; clearing now would
    // take it away again.
    assert.deepEqual(world.asked(), [LINK]);
    await world.poll(5);
    assert.deepEqual(world.asked(), []);
});

test('a failed removal is repeated', async () => {
    const world = await started();
    world.show(LINK);
    await world.poll(2);
    world.login = login();
    world.answer = () => ({ ok: false, status: 500 });
    await world.poll(2);
    world.answer = () => ({ ok: true, status: 200 });
    await world.poll(3);
    assert.deepEqual(world.asked(), [LINK, 'dismiss', 'dismiss', 'dismiss']);
});

test('no answer to the post: the notification may be up, so it is cleared once the link is gone', async () => {
    const world = await started();
    world.show(LINK);
    world.answer = () => { throw new TypeError('fetch failed'); };
    await world.poll(2);
    world.show(null);
    world.answer = () => ({ ok: true, status: 200 });
    await world.poll(3);
    assert.deepEqual(world.asked(), [LINK, 'dismiss']);
});

test('a Supervisor that never answers is given up after the time limit', async () => {
    const world = setup({ requestTimeoutMs: 20 });
    world.answer = (_, init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason));
    });
    // AbortSignal.timeout does not keep Node alive by itself.
    const keepAlive = setInterval(() => {}, 1000);
    try {
        assert.equal(await world.poll(), 5000);
    } finally {
        clearInterval(keepAlive);
    }
    assert.equal(REQUEST_TIMEOUT_MS, 10000);
});

test('neither the link nor the token reaches the log', async () => {
    const world = await started();
    world.show(LINK);
    world.answer = () => { throw new Error(`${LINK} ${TOKEN}`); };
    await world.poll(3);
    world.answer = () => ({ ok: true, status: 200 });
    await world.poll();
    world.login = login();
    await world.poll();
    assert.ok(world.logs.length >= 3, world.logs.join('\n'));
    for (const line of world.logs) {
        assert.ok(!/authorize|_8E9|secret/.test(line), line);
    }
});

test('no failure around it makes poll reject', async () => {
    const boom = () => { throw new Error('boom'); };
    for (const broken of [{ tmux: boom }, { stat: boom }, { foreground: boom }, { fetch: boom }, { log: boom }]) {
        const world = setup(broken);
        world.show(LINK);
        for (let i = 0; i < 4; i++) assert.equal(typeof await world.poll(), 'number', Object.keys(broken)[0]);
    }
});
