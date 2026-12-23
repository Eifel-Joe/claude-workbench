#!/usr/bin/env node
'use strict';

/**
 * Panel helpers (image-service/public/workbench-ui.js): Shift+Enter inserts a
 * newline instead of submitting (mattbsea's fork, commit 6e44e41f), and the
 * auto-continue button's label.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ui = require(path.join(__dirname, '..', 'claude-workbench', 'image-service', 'public', 'workbench-ui.js'));

function key(extra) {
    return Object.assign({
        type: 'keydown', key: 'Enter', shiftKey: true,
        ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    }, extra);
}

test('isShiftEnter matches plain Shift+Enter only', () => {
    assert.equal(ui.isShiftEnter(key()), true);
    assert.equal(ui.isShiftEnter(key({ shiftKey: false })), false);
    assert.equal(ui.isShiftEnter(key({ ctrlKey: true })), false);
    assert.equal(ui.isShiftEnter(key({ altKey: true })), false);
    assert.equal(ui.isShiftEnter(key({ metaKey: true })), false);
    assert.equal(ui.isShiftEnter(key({ type: 'keyup' })), false);
    assert.equal(ui.isShiftEnter(key({ isComposing: true })), false);
    assert.equal(ui.isShiftEnter(key({ key: 'a' })), false);
});

function fakeWindow(term) {
    const listeners = [];
    return {
        term,
        addEventListener(type, fn, capture) { listeners.push({ type, fn, capture }); },
        fire(event) {
            const e = Object.assign({
                prevented: false, stopped: false,
                preventDefault() { this.prevented = true; },
                stopImmediatePropagation() { this.stopped = true; },
            }, event);
            for (const l of listeners) if (l.type === e.type) l.fn(e);
            return e;
        },
        listeners,
    };
}

test('Shift+Enter sends backslash + CR as typed input and stops the event', () => {
    const inputs = [];
    const win = fakeWindow({ input(data, wasUserInput) { inputs.push([data, wasUserInput]); } });
    assert.equal(ui.installShiftEnter(win), true);
    assert.equal(win.listeners[0].capture, true, 'must run before xterm (capture phase)');

    const e = win.fire(key());
    assert.deepEqual(inputs, [['\\\r', true]]);
    assert.equal(e.prevented, true);
    assert.equal(e.stopped, true);

    const plain = win.fire(key({ shiftKey: false }));
    assert.equal(inputs.length, 1, 'plain Enter is left to xterm');
    assert.equal(plain.prevented, false);
});

test('without term.input Shift+Enter is left alone', () => {
    const win = fakeWindow({});
    ui.installShiftEnter(win);
    const e = win.fire(key());
    assert.equal(e.prevented, false);
});

test('installShiftEnter installs once per window', () => {
    const win = fakeWindow({ input() {} });
    assert.equal(ui.installShiftEnter(win), true);
    assert.equal(ui.installShiftEnter(win), false);
    assert.equal(win.listeners.length, 1);
});

const fmt = (iso) => `T(${iso})`;

test('autoContinueLabel shows off, on, the planned time and unknown', () => {
    assert.deepEqual(ui.autoContinueLabel(null, fmt),
        { text: 'Auto-continue: ?', short: '?', on: false, title: 'Auto-continue after a usage limit: state unknown' });
    assert.deepEqual(ui.autoContinueLabel({ enabled: false, scheduled: [] }, fmt),
        { text: 'Auto-continue: off', short: 'off', on: false, title: 'Auto-continue after a usage limit is off - click to switch it on' });
    assert.deepEqual(ui.autoContinueLabel({ enabled: true, scheduled: [] }, fmt),
        { text: 'Auto-continue: on', short: 'on', on: true, title: 'Auto-continue after a usage limit is on - click to switch it off' });
    assert.deepEqual(ui.autoContinueLabel({ enabled: true, scheduled: [{ pane: '%0', at: 'A' }, { pane: '%1', at: 'B' }] }, fmt),
        { text: 'Continue T(A)', short: 'T(A)', on: true, title: 'Sends "continue" at T(A) - click to switch auto-continue off' });
});

test('keySequence maps the six keys', () => {
    assert.equal(ui.keySequence('esc', {}), '\x1b');
    assert.equal(ui.keySequence('up', {}), '\x1b[A');
    assert.equal(ui.keySequence('down', {}), '\x1b[B');
    assert.equal(ui.keySequence('enter', {}), '\r');
    assert.equal(ui.keySequence('shift-tab', {}), '\x1b[Z');
    assert.equal(ui.keySequence('ctrl-c', {}), '\x03');
});

test('keySequence sends SS3 arrows in application cursor mode', () => {
    const term = { modes: { applicationCursorKeysMode: true } };
    assert.equal(ui.keySequence('up', term), '\x1bOA');
    assert.equal(ui.keySequence('down', term), '\x1bOB');
    assert.equal(ui.keySequence('esc', term), '\x1b');
    assert.equal(ui.keySequence('up', { modes: { applicationCursorKeysMode: false } }), '\x1b[A');
});

test('keySequence copes with a missing term or modes and unknown names', () => {
    assert.equal(ui.keySequence('up', null), '\x1b[A');
    assert.equal(ui.keySequence('down', {}), '\x1b[B');
    assert.equal(ui.keySequence('tab', {}), null);
    assert.equal(ui.keySequence('toString', {}), null);
});

test('createCtrlCGuard lets one Ctrl+C through per two seconds', () => {
    const clock = { t: 10000 };
    const allow = ui.createCtrlCGuard(() => clock.t);
    assert.equal(allow(), true);
    clock.t += 1000;
    assert.equal(allow(), false);
    clock.t += 999;
    assert.equal(allow(), false);
    clock.t += 1;
    assert.equal(allow(), true);
});

test('createCtrlCGuard counts from the last Ctrl+C actually let through', () => {
    const clock = { t: 0 };
    const allow = ui.createCtrlCGuard(() => clock.t, 2000);
    assert.equal(allow(), true);   // sent at 0
    clock.t = 1500;
    assert.equal(allow(), false);  // refused, does not restart the window
    clock.t = 2000;
    assert.equal(allow(), true);   // 2 s after the sent one
});

// Fake key bar: a container with buttons (dataset.key) and one listener list.
function fakeBar(keys) {
    const listeners = {};
    const listenerOptions = {};
    const bar = {
        parentNode: null,
        addEventListener(type, fn, opts) {
            (listeners[type] = listeners[type] || []).push(fn);
            listenerOptions[type] = opts;
        },
        listenerOptions,
        fire(type, target, extra) {
            const e = Object.assign({
                type, target, prevented: false,
                preventDefault() { this.prevented = true; },
            }, extra);
            for (const fn of listeners[type] || []) fn(e);
            return e;
        },
        listeners,
        buttons: {},
    };
    for (const k of keys) {
        const classes = new Set();
        bar.buttons[k] = {
            dataset: { key: k },
            parentNode: bar,
            textContent: k === 'ctrl-c' ? '^C' : k,
            attrs: { 'aria-label': k === 'ctrl-c' ? 'Ctrl+C' : k },
            getAttribute(n) { return Object.prototype.hasOwnProperty.call(this.attrs, n) ? this.attrs[n] : null; },
            setAttribute(n, v) { this.attrs[n] = String(v); },
            removeAttribute(n) { delete this.attrs[n]; },
            getBoundingClientRect: () => ({ left: 300, right: 360, top: 800, bottom: 840 }),
            classList: {
                add: (c) => classes.add(c),
                remove: (c) => classes.delete(c),
                contains: (c) => classes.has(c),
            },
        };
    }
    return bar;
}

function fakeTerm(extra) {
    const sent = [];
    return Object.assign({ sent, input(data, user) { sent.push([data, user]); } }, extra);
}

const ALL_KEYS = ['esc', 'up', 'down', 'enter', 'shift-tab', 'ctrl-c'];

test('installKeyBar sends the tapped key as typed input', () => {
    const bar = fakeBar(ALL_KEYS);
    const term = fakeTerm();
    assert.equal(ui.installKeyBar(bar, () => term), true);
    bar.fire('click', bar.buttons.down);
    bar.fire('click', bar.buttons.enter);
    bar.fire('click', bar.buttons['shift-tab']);
    assert.deepEqual(term.sent, [['\x1b[B', true], ['\r', true], ['\x1b[Z', true]]);
});

test('installKeyBar keeps the focus in the terminal without cancelling pointerdown', () => {
    const bar = fakeBar(ALL_KEYS);
    ui.installKeyBar(bar, () => fakeTerm());
    // WebKit drops the tap's click after a cancelled pointerdown: no key is sent.
    assert.equal(bar.fire('pointerdown', bar.buttons.esc).prevented, false);
    assert.equal(bar.fire('mousedown', bar.buttons.esc).prevented, true);
    // A tap on the bar's gap is not a key: leave it alone.
    assert.equal(bar.fire('mousedown', bar).prevented, false);
});

// iOS Safari only applies :active to an element under a touch listener;
// without it a tap shows no feedback and people tap ↑ or ↵ twice.
test('installKeyBar listens for touchstart so iOS shows the tap', () => {
    const bar = fakeBar(ALL_KEYS);
    ui.installKeyBar(bar, () => fakeTerm());
    assert.equal((bar.listeners.touchstart || []).length, 1);
    assert.deepEqual(bar.listenerOptions.touchstart, { passive: true });
    // It must not cancel anything: the click has to follow.
    assert.equal(bar.fire('touchstart', bar.buttons.up).prevented, false);
});

test('installKeyBar finds the key from a child of the button', () => {
    const bar = fakeBar(ALL_KEYS);
    const term = fakeTerm();
    ui.installKeyBar(bar, () => term);
    const label = { parentNode: bar.buttons.up };
    bar.fire('click', label);
    assert.deepEqual(term.sent, [['\x1b[A', true]]);
});

test('installKeyBar does nothing while there is no terminal yet', () => {
    const bar = fakeBar(ALL_KEYS);
    let term = null;
    ui.installKeyBar(bar, () => term, { now: () => 0, setTimeout: () => {} });
    bar.fire('click', bar.buttons['ctrl-c']);           // start page: no term
    assert.equal(bar.buttons['ctrl-c'].textContent, '^C');
    term = fakeTerm({ input: undefined });
    bar.fire('click', bar.buttons.esc);                 // term without input()
    term = fakeTerm();
    bar.fire('click', bar.buttons['ctrl-c']);           // guard was not used up
    assert.deepEqual(term.sent, [['\x03', true]]);
});

test('installKeyBar reads the terminal on every tap', () => {
    const bar = fakeBar(ALL_KEYS);
    const first = fakeTerm();
    const second = fakeTerm({ modes: { applicationCursorKeysMode: true } });
    let current = first;
    ui.installKeyBar(bar, () => current);
    bar.fire('click', bar.buttons.up);
    current = second;                                   // iframe reloaded, vim running
    bar.fire('click', bar.buttons.up);
    assert.deepEqual(first.sent, [['\x1b[A', true]]);
    assert.deepEqual(second.sent, [['\x1bOA', true]]);
});

test('installKeyBar guards Ctrl+C and shows wait until it is free again', () => {
    const bar = fakeBar(ALL_KEYS);
    const term = fakeTerm();
    const clock = { t: 0 };
    const timers = [];
    ui.installKeyBar(bar, () => term, {
        now: () => clock.t,
        setTimeout: (fn, ms) => timers.push([fn, ms]),
    });
    const ctrlC = bar.buttons['ctrl-c'];
    bar.fire('click', ctrlC);
    clock.t = 500;
    bar.fire('click', ctrlC);
    assert.deepEqual(term.sent, [['\x03', true]]);
    assert.equal(ctrlC.textContent, 'wait');
    assert.equal(ctrlC.classList.contains('key-wait'), true);
    assert.equal(timers.length, 1);
    assert.equal(timers[0][1], 2000);
    timers[0][0]();                                     // 2 s later
    assert.equal(ctrlC.textContent, '^C');
    assert.equal(ctrlC.classList.contains('key-wait'), false);
    clock.t = 2000;
    bar.fire('click', ctrlC);
    assert.equal(term.sent.length, 2);
});

test('installKeyBar announces the locked Ctrl+C as locked, then restores it', () => {
    const bar = fakeBar(ALL_KEYS);
    const term = fakeTerm();
    const clock = { t: 0 };
    const timers = [];
    ui.installKeyBar(bar, () => term, {
        now: () => clock.t,
        setTimeout: (fn, ms) => timers.push([fn, ms]),
    });
    const ctrlC = bar.buttons['ctrl-c'];
    bar.fire('click', ctrlC);
    assert.equal(ctrlC.getAttribute('aria-disabled'), 'true');
    assert.equal(ctrlC.getAttribute('aria-label'), 'Ctrl+C, locked, wait a moment');
    // A refused second tap changes nothing and starts no second timer.
    clock.t = 500;
    bar.fire('click', ctrlC);
    assert.equal(timers.length, 1);
    assert.equal(ctrlC.getAttribute('aria-label'), 'Ctrl+C, locked, wait a moment');
    timers[0][0]();
    assert.equal(ctrlC.getAttribute('aria-disabled'), null);
    assert.equal(ctrlC.getAttribute('aria-label'), 'Ctrl+C');
});

test('installKeyBar restores the original label, not a hard-coded one', () => {
    const bar = fakeBar(ALL_KEYS);
    const ctrlC = bar.buttons['ctrl-c'];
    ctrlC.attrs['aria-label'] = 'Strg+C';
    const timers = [];
    ui.installKeyBar(bar, () => fakeTerm(), { now: () => 0, setTimeout: (fn) => timers.push(fn) });
    bar.fire('click', ctrlC);
    timers[0]();
    assert.equal(ctrlC.getAttribute('aria-label'), 'Strg+C');
});

// A late timer (iOS throttles pages) must not leave the key announced as locked
// when the guard's clock already allowed the next tap.
test('installKeyBar keeps the original label when a late timer overlaps the next lock', () => {
    const bar = fakeBar(ALL_KEYS);
    const clock = { t: 0 };
    const timers = [];
    ui.installKeyBar(bar, () => fakeTerm(), {
        now: () => clock.t,
        setTimeout: (fn) => timers.push(fn),
    });
    const ctrlC = bar.buttons['ctrl-c'];
    bar.fire('click', ctrlC);
    clock.t = 2000;                       // guard is free, first timer has not fired
    bar.fire('click', ctrlC);
    assert.equal(timers.length, 2);
    timers[0]();                          // late first timer: second lock still running
    assert.equal(ctrlC.getAttribute('aria-disabled'), 'true');
    timers[1]();
    assert.equal(ctrlC.getAttribute('aria-disabled'), null);
    assert.equal(ctrlC.getAttribute('aria-label'), 'Ctrl+C');
});

test('installKeyBar gives a Ctrl+C button without a label none back', () => {
    const bar = fakeBar(ALL_KEYS);
    const ctrlC = bar.buttons['ctrl-c'];
    delete ctrlC.attrs['aria-label'];
    const timers = [];
    ui.installKeyBar(bar, () => fakeTerm(), { now: () => 0, setTimeout: (fn) => timers.push(fn) });
    bar.fire('click', ctrlC);
    assert.equal(ctrlC.getAttribute('aria-label'), 'Ctrl+C, locked, wait a moment');
    timers[0]();
    assert.equal(ctrlC.getAttribute('aria-label'), null);
});

test('installKeyBar installs once per bar', () => {
    const bar = fakeBar(ALL_KEYS);
    const term = fakeTerm();
    assert.equal(ui.installKeyBar(bar, () => term), true);
    assert.equal(ui.installKeyBar(bar, () => term), false);
    bar.fire('click', bar.buttons.esc);
    assert.deepEqual(term.sent, [['\x1b', true]]);
    assert.equal(ui.installKeyBar(null, () => term), false);
});

// The look of the bar cannot run in node, so the rules are checked as text. The
// effect on a real iPhone (no menu, clear of the home bar) is checked by hand.
function cssBlock(selector) {
    const html = require('node:fs').readFileSync(
        path.join(__dirname, '..', 'claude-workbench', 'image-service', 'public', 'index.html'), 'utf8');
    const start = html.indexOf('\n        ' + selector + ' {');
    assert.notEqual(start, -1, 'rule not found: ' + selector);
    return html.slice(start, html.indexOf('}', start));
}

test('key bar buttons show no iOS callout menu on a long press', () => {
    const rule = cssBlock('#key-bar button');
    assert.match(rule, /-webkit-touch-callout:\s*none;/);
    assert.match(rule, /user-select:\s*none;/);
});

test('key bar keeps clear of the iPhone home bar', () => {
    assert.match(cssBlock('#key-bar'),
        /padding-bottom:\s*max\(4px,\s*env\(safe-area-inset-bottom\)\);/);
});

// --- Holding ^C (n80) ---

// A clock whose timers run when the test moves it.
function fakeClock() {
    const timers = new Map();
    let id = 0;
    return {
        t: 0,
        now() { return this.t; },
        setTimeout(fn, ms) { timers.set(++id, { fn, at: this.t + ms }); return id; },
        clearTimeout(n) { timers.delete(n); },
        advance(ms) {
            const end = this.t + ms;
            for (;;) {
                const next = [...timers].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
                if (!next) break;
                timers.delete(next[0]);
                this.t = next[1].at;
                next[1].fn();
            }
            this.t = end;
        },
    };
}

const ON_KEY = { isPrimary: true, button: 0, pointerId: 1, clientX: 330, clientY: 820 };
const BESIDE = { ...ON_KEY, clientX: 200 };

function holdSetup() {
    const clock = fakeClock();
    const bar = fakeBar(ALL_KEYS);
    const state = { term: fakeTerm(), blocked: 0 };
    ui.installKeyBar(bar, () => state.term, {
        now: () => clock.now(),
        setTimeout: (fn, ms) => clock.setTimeout(fn, ms),
        clearTimeout: (n) => clock.clearTimeout(n),
        onBlocked: () => { state.blocked++; },
    });
    const key = bar.buttons['ctrl-c'];
    return Object.assign(state, {
        clock, bar, key,
        press: (extra) => bar.fire('pointerdown', key, { ...ON_KEY, ...extra }),
        // What a browser does when the finger leaves the screen on the key.
        release: () => { bar.fire('pointerup', key, ON_KEY); bar.fire('click', key); },
        sent: () => state.term.sent.map(([data]) => data).join(''),
    });
}

test('holding ^C for a second sends it twice, and letting go adds nothing', () => {
    const s = holdSetup();
    s.press();
    assert.equal(s.key.classList.contains('key-holding'), true);
    s.clock.advance(999);
    assert.equal(s.sent(), '');
    s.clock.advance(1);
    assert.equal(s.sent(), '\x03');
    assert.equal(s.key.classList.contains('key-holding'), false);
    assert.equal(s.key.textContent, 'wait');
    s.clock.advance(249);
    assert.equal(s.sent(), '\x03');
    s.clock.advance(1);
    assert.equal(s.sent(), '\x03\x03');
    assert.deepEqual(s.term.sent[1], ['\x03', true]);
    s.clock.advance(5000);              // the finger stays down
    s.release();
    assert.equal(s.sent(), '\x03\x03');
});

test('after holding, ^C stays locked for two seconds from the second one', () => {
    const s = holdSetup();
    s.press();
    s.clock.advance(1250);
    s.release();
    s.clock.advance(1000);
    // A third Ctrl+C would reach the session picker and end it.
    s.press();
    s.release();
    s.press();
    s.clock.advance(900);
    s.release();
    assert.equal(s.sent(), '\x03\x03');
    assert.equal(s.key.textContent, 'wait');
    s.clock.advance(100);
    assert.equal(s.key.textContent, '^C');
    assert.equal(s.key.getAttribute('aria-disabled'), null);
    s.press();
    s.release();
    assert.equal(s.sent(), '\x03\x03\x03');
});

test('letting go before the second is up is a plain tap', () => {
    const s = holdSetup();
    s.press();
    s.clock.advance(990);
    s.release();
    assert.equal(s.key.classList.contains('key-holding'), false);
    s.clock.advance(3000);
    assert.equal(s.sent(), '\x03');
});

test('moving the finger off the key calls it off, also when it comes back', () => {
    const s = holdSetup();
    s.press();
    s.bar.fire('pointermove', s.key, { ...ON_KEY, clientX: 310 });   // still on it
    assert.equal(s.key.classList.contains('key-holding'), true);
    s.bar.fire('pointermove', s.key, BESIDE);
    assert.equal(s.key.classList.contains('key-holding'), false);
    s.bar.fire('pointermove', s.key, ON_KEY);
    s.clock.advance(3000);
    s.release();
    assert.equal(s.sent(), '');
    // The next tap counts again.
    s.press();
    s.release();
    assert.equal(s.sent(), '\x03');
});

test('a mouse that leaves the key calls it off too', () => {
    const s = holdSetup();
    s.press();
    s.bar.fire('pointerout', s.key, BESIDE);
    s.clock.advance(3000);
    assert.equal(s.sent(), '');
});

test('a cancelled touch sends nothing', () => {
    const s = holdSetup();
    s.press();
    s.bar.fire('pointercancel', s.key, ON_KEY);
    s.clock.advance(3000);
    assert.equal(s.sent(), '');
});

test('a touch cancelled after holding leaves the next click alone', () => {
    const s = holdSetup();
    s.press();
    s.clock.advance(1250);
    s.bar.fire('pointercancel', s.key, ON_KEY);
    s.clock.advance(2500);
    s.bar.fire('click', s.key);
    assert.equal(s.sent(), '\x03\x03\x03');
});

// Some browsers send no click after a long press, and a screen reader's click
// comes without a pointerdown: it must not be taken for the missing one.
test('a click long after holding is a new one', () => {
    const s = holdSetup();
    s.press();
    s.clock.advance(1250);
    s.bar.fire('pointerup', s.key, ON_KEY);
    s.clock.advance(2500);
    s.bar.fire('click', s.key);
    assert.equal(s.sent(), '\x03\x03\x03');
});

test('a refused second tap says so, and holding works while the key is locked', () => {
    const s = holdSetup();
    s.press();
    s.release();
    assert.equal(s.blocked, 0);
    s.clock.advance(200);
    s.press();
    s.release();
    assert.equal(s.blocked, 1);
    assert.equal(s.sent(), '\x03');
    s.press();
    s.clock.advance(1250);
    s.release();
    assert.equal(s.sent(), '\x03\x03\x03');
    assert.equal(s.blocked, 1);
});

test('the lock of an earlier tap does not end the lock after holding', () => {
    const s = holdSetup();
    s.press();
    s.release();
    s.press();
    s.clock.advance(2100);              // the tap's own two seconds are over
    assert.equal(s.key.textContent, 'wait');
    assert.equal(s.key.getAttribute('aria-disabled'), 'true');
    s.clock.advance(2000);
    assert.equal(s.key.getAttribute('aria-label'), 'Ctrl+C');
});

test('holding without a terminal uses nothing up', () => {
    const s = holdSetup();
    const term = s.term;
    s.term = null;
    s.press();
    s.clock.advance(1250);
    s.release();
    assert.equal(s.key.textContent, '^C');
    s.term = term;
    s.press();
    s.clock.advance(1250);
    assert.equal(s.sent(), '\x03\x03');
});

test('a terminal that reloaded between the two gets no Ctrl+C', () => {
    const s = holdSetup();
    const first = s.term;
    s.press();
    s.clock.advance(1100);
    s.term = fakeTerm();
    s.clock.advance(1000);
    assert.equal(s.sent(), '');
    assert.equal(first.sent.length, 1);
});

test('only the first finger or the main mouse button holds, and only ^C', () => {
    const s = holdSetup();
    s.press({ isPrimary: false });
    s.clock.advance(2000);
    s.press({ button: 2 });
    s.clock.advance(2000);
    s.bar.fire('pointerdown', s.bar.buttons.esc, ON_KEY);
    s.clock.advance(2000);
    assert.equal(s.sent(), '');
});

test('a long press opens no menu, and pointerdown is still left alone', () => {
    const s = holdSetup();
    assert.equal(s.bar.fire('contextmenu', s.key).prevented, true);
    assert.equal(s.press().prevented, false);
});

test('^C does not scroll or zoom under the finger', () => {
    assert.match(cssBlock('#key-bar [data-key="ctrl-c"]'), /touch-action:\s*none;/);
});

test('the header names the version, or says that this is a local build', () => {
    assert.strictEqual(ui.versionLabel('3.6.7'), ' 3.6.7');
    assert.strictEqual(ui.versionLabel(''), ' (local build)');
    assert.strictEqual(ui.versionLabel(undefined), ' (local build)');
});
