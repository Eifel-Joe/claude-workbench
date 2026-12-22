#!/usr/bin/env node
'use strict';

/**
 * Unit tests for image-service/ingress-guard.js: who may reach the panel and
 * the terminal, and what the log says about everyone else. The wiring into
 * server.js (routes, WebSocket) is covered by test-image-service.js, the real
 * Docker network by ci-boot-smoke.sh.
 */

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const { createIngressGuard } = require(path.join(
    __dirname, '..', 'claude-workbench', 'image-service', 'ingress-guard.js'));

const FOREIGN = '172.30.33.5'; // another app on the internal network
const TEXT = 'Only Home Assistant ingress may connect to this app.';

function guard(env = {}, now = () => 0) {
    const lines = [];
    return { lines, ...createIngressGuard({ env, now, log: (line) => lines.push(line) }) };
}

// Express request/response as far as the middleware touches them.
function call(g, remoteAddress, headers = {}) {
    const out = { status: null, type: null, body: null, next: false };
    const res = {
        status(code) { out.status = code; return this; },
        type(t) { out.type = t; return this; },
        send(b) { out.body = b; return this; }
    };
    g.middleware({ socket: { remoteAddress }, headers, url: '/terminal/?secret=1' }, res,
        () => { out.next = true; });
    return out;
}

test('ingress and loopback are allowed, also as IPv4-mapped IPv6', () => {
    const g = guard();
    for (const a of ['172.30.32.2', '::ffff:172.30.32.2', '::FFFF:172.30.32.2',
        '127.0.0.1', '127.0.0.53', '::1', '::ffff:127.0.0.1']) {
        assert.strictEqual(g.allowed(a), true, a);
    }
});

test('every other address is refused', () => {
    const g = guard();
    for (const a of [FOREIGN, '172.30.32.1', '172.30.32.20', '::ffff:172.30.33.5',
        '192.168.1.20', '127.0.0.1.example', '1127.0.0.1', '::ffff:', '', undefined, null]) {
        assert.strictEqual(g.allowed(a), false, String(a));
    }
});

test('the middleware answers 403 and never calls the route', () => {
    // X-Ingress-Path is set by the caller, so it proves nothing.
    const out = call(guard(), FOREIGN, { 'x-ingress-path': '/api/hassio_ingress/x',
        'x-forwarded-for': '172.30.32.2' });
    assert.deepStrictEqual(out, { status: 403, type: 'text/plain', body: TEXT, next: false });
});

test('the middleware passes ingress on untouched', () => {
    assert.deepStrictEqual(call(guard(), '172.30.32.2'),
        { status: null, type: null, body: null, next: true });
});

function fakeSocket(remoteAddress, { endThrows = false } = {}) {
    return {
        remoteAddress, written: '', destroyed: false, handlers: {},
        on(event, fn) { this.handlers[event] = fn; return this; },
        end(data, done) {
            if (endThrows) throw new Error('write after end');
            this.written += data;
            this.flushed = done;
        },
        destroy() { this.destroyed = true; }
    };
}

test('a refused upgrade gets 403 and a closed socket', () => {
    const socket = fakeSocket(FOREIGN);
    assert.strictEqual(guard().upgrade({ socket, url: '/terminal/ws' }, socket), false);
    assert.match(socket.written, /^HTTP\/1\.1 403 Forbidden\r\n/);
    assert.match(socket.written, /\r\nConnection: close\r\n/);
    assert.ok(socket.written.endsWith(`\r\n\r\n${TEXT}`));
    // A peer that resets now must not end the service.
    assert.strictEqual(typeof socket.handlers.error, 'function');
    // Without destroy() a client that keeps its side open keeps the socket.
    assert.strictEqual(socket.destroyed, false, 'the 403 must go out first');
    socket.flushed();
    assert.strictEqual(socket.destroyed, true);
});

test('an upgrade from ingress is left alone', () => {
    const socket = fakeSocket('172.30.32.2');
    assert.strictEqual(guard().upgrade({ socket }, socket), true);
    assert.strictEqual(socket.written, '');
    assert.strictEqual(socket.destroyed, false);
});

test('a refused upgrade never throws, a socket that cannot be written is destroyed', () => {
    const socket = fakeSocket(undefined, { endThrows: true });
    assert.strictEqual(guard().upgrade({ socket }, socket), false);
    assert.strictEqual(socket.destroyed, true);
});

test('DEV_ALLOW_ANY_CLIENT=1 opens a run without a Supervisor and says so once', () => {
    const g = guard({ DEV_ALLOW_ANY_CLIENT: '1' });
    assert.strictEqual(g.allowed(FOREIGN), true);
    assert.strictEqual(call(g, FOREIGN).next, true);
    assert.strictEqual(g.lines.length, 1);
    assert.match(g.lines[0], /DEV_ALLOW_ANY_CLIENT=1: every client may open the terminal/);
});

test('DEV_ALLOW_ANY_CLIENT is ignored in a real installation', () => {
    for (const name of ['SUPERVISOR_TOKEN', 'HASSIO_TOKEN', 'SUPERVISOR_SOCKET']) {
        const g = guard({ DEV_ALLOW_ANY_CLIENT: '1', [name]: 'x' });
        assert.strictEqual(g.allowed(FOREIGN), false, name);
        assert.strictEqual(g.lines.length, 1, name);
        assert.match(g.lines[0], /DEV_ALLOW_ANY_CLIENT is ignored/);
    }
});

test('only the exact value 1 opens access', () => {
    for (const value of ['0', 'true', 'yes', '', ' 1']) {
        assert.strictEqual(guard({ DEV_ALLOW_ANY_CLIENT: value }).allowed(FOREIGN), false, value);
    }
});

test('the log names the address once a minute and counts the rest', () => {
    let now = 1000;
    const g = guard({}, () => now);
    const line = `Refused a connection from ${FOREIGN}: only Home Assistant ingress may connect`;
    for (let i = 0; i < 5; i++) call(g, `::ffff:${FOREIGN}`);
    assert.deepStrictEqual(g.lines, [line]);

    call(g, '172.30.33.9');
    assert.strictEqual(g.lines.length, 2, 'a second address gets its own line');

    now += 59_999;
    call(g, FOREIGN);
    assert.strictEqual(g.lines.length, 2);
    now += 1;
    call(g, FOREIGN);
    assert.strictEqual(g.lines[2], `${line} (5 more since the last message)`);
    now += 60_000;
    call(g, FOREIGN);
    assert.strictEqual(g.lines[3], line, 'the count starts over');
});

test('upgrades and requests share one log limit', () => {
    const g = guard();
    call(g, FOREIGN);
    const socket = fakeSocket(FOREIGN);
    g.upgrade({ socket }, socket);
    assert.strictEqual(g.lines.length, 1);
});

test('at most 256 addresses are remembered, the oldest goes first', () => {
    const g = guard();
    const address = (i) => `10.0.${i >> 8}.${i & 255}`;
    for (let i = 0; i < 300; i++) call(g, address(i));
    assert.strictEqual(g.lines.length, 300);
    call(g, address(299)); // still remembered: no new line
    call(g, address(44));  // the oldest one kept (300 - 256)
    assert.strictEqual(g.lines.length, 300);
    call(g, address(43));  // dropped: logged again
    assert.strictEqual(g.lines.length, 301);
});

test('an unknown address is logged as such', () => {
    const g = guard();
    call(g, undefined);
    assert.match(g.lines[0], /^Refused a connection from unknown address: /);
});
