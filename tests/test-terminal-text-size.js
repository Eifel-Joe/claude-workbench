#!/usr/bin/env node
'use strict';

/**
 * Terminal text size, kept per browser (n58,
 * image-service/public/terminal-text-size.js). The button and the popover are
 * covered by tests/browser/test-text-size.mjs.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const api = require(path.join(__dirname, '..', 'claude-workbench', 'image-service', 'public', 'terminal-text-size.js'));
const KEY = 'claude-workbench.terminal-font-size';

function memory(saved) {
    const data = saved === undefined ? {} : { [KEY]: saved };
    return {
        data,
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
        removeItem: (key) => { delete data[key]; },
    };
}

function terminal() {
    return { options: { fontSize: 13 }, fits: 0, fit() { this.fits++; } };
}

function control(saved) {
    const storage = memory(saved);
    const shown = [];
    const logged = [];
    const size = api.create({ storage, onChange: (n) => shown.push(n), log: (...args) => logged.push(args) });
    return { storage, shown, logged, size };
}

test('the saved size counts, within its limits', () => {
    for (const [saved, expected] of [['16', 16], ['99', 32], ['2', 8], ['15.6', 16], ['abc', 13], ['', 13], [undefined, 13]]) {
        const { size, shown } = control(saved);
        assert.equal(size.size(), expected, `saved ${saved}`);
        assert.deepEqual(shown, [expected], 'shown at once');
    }
});

test('a step changes, saves and shows the size and refits the terminal once', () => {
    const { size, storage, shown } = control();
    const term = terminal();
    size.attach(term);
    assert.equal(term.fits, 0, 'nothing to do at the default');
    size.step(1);
    assert.equal(term.options.fontSize, 14);
    assert.equal(term.fits, 1);
    assert.equal(storage.data[KEY], '14');
    size.step(-1);
    size.step(-1);
    assert.equal(term.options.fontSize, 12);
    assert.deepEqual(shown, [13, 14, 13, 12]);
});

test('steps end at 8 and 32', () => {
    const large = control('31');
    large.size.step(1);
    large.size.step(1);
    assert.equal(large.size.size(), 32);
    assert.deepEqual(large.shown, [31, 32]);
    const small = control('9');
    small.size.step(-1);
    small.size.step(-1);
    assert.equal(small.size.size(), 8);
});

test('reset goes back to 13 and forgets the saved size', () => {
    const { size, storage } = control('20');
    const term = terminal();
    size.attach(term);
    size.reset();
    assert.equal(term.options.fontSize, 13);
    assert.deepEqual(storage.data, {});
});

test('a new terminal after a reload gets the size again', () => {
    const { size } = control('18');
    const first = terminal();
    size.attach(first);
    const second = terminal();
    size.attach(second);
    assert.deepEqual([second.options.fontSize, second.fits], [18, 1]);
    size.step(1);
    assert.deepEqual([first.options.fontSize, second.options.fontSize], [18, 19]);
});

test('a change before the terminal is up is applied once it is', () => {
    const { size } = control();
    size.step(1);
    size.attach(null);
    const term = terminal();
    size.attach(term);
    assert.equal(term.options.fontSize, 14);
});

test('without storage the size lasts until the page reloads', () => {
    const denied = () => { throw new Error('SecurityError'); };
    for (const storage of [null, { getItem: denied, setItem: denied, removeItem: denied }]) {
        const size = api.create({ storage });
        const term = terminal();
        size.attach(term);
        size.step(1);
        assert.equal(term.options.fontSize, 14);
        size.reset();
        assert.equal(term.options.fontSize, 13);
    }
});

test('browserStorage: the one that lasts as long as the tab, on request', () => {
    const win = { localStorage: {}, sessionStorage: {} };
    assert.equal(api.browserStorage(win, 'sessionStorage'), win.sessionStorage);
    assert.equal(api.browserStorage(win), win.localStorage);
});

test('browserStorage: null when the browser refuses access', () => {
    const storage = memory();
    assert.equal(api.browserStorage({ localStorage: storage }), storage);
    assert.equal(api.browserStorage(Object.defineProperty({}, 'localStorage', {
        get() { throw new Error('SecurityError'); },
    })), null);
});

test('a terminal that is going away is logged, not thrown', () => {
    const { size, logged } = control('18');
    size.attach({ options: { fontSize: 13 }, fit() { throw new Error('gone'); } });
    assert.equal(logged.length, 1);
    size.attach({});
    size.step(1);
    assert.equal(size.size(), 19);
});
