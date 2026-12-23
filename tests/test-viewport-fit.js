#!/usr/bin/env node
'use strict';

/**
 * How high the panel may be while the on-screen keyboard is open (p02,
 * image-service/public/viewport-fit.js). iOS reports the keyboard only to the
 * outermost window. tests/browser/test-keyboard-fit.mjs has the real page.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const api = require(path.join(__dirname, '..', 'claude-workbench', 'image-service', 'public', 'viewport-fit.js'));

// A phone of 844 px, the panel below Home Assistant's 56 px header.
const own = { height: 788, scale: 1 };
const outer = (extra) => Object.assign({ height: 844, offsetTop: 0, scale: 1, windowHeight: 844, frameTop: 56 }, extra);
const full = (height) => ({ height, aboveKeyboard: false });
const above = (height) => ({ height, aboveKeyboard: true });

test('without a keyboard the panel keeps its own height', () => {
    assert.deepEqual(api.fit(own, null), full(788));
    assert.deepEqual(api.fit(own, outer()), full(788));
    assert.deepEqual(api.fit(own, outer({ height: 843.4 })), full(788), 'rounding is no keyboard');
});

test('with a keyboard the panel ends at its upper edge', () => {
    assert.deepEqual(api.fit(own, outer({ height: 508 })), above(452));
    // iOS may have moved the visible part down to show the input.
    assert.deepEqual(api.fit(own, outer({ height: 508, offsetTop: 200 })), above(652));
    // Moved to the very bottom, the panel is not made larger than it is.
    assert.deepEqual(api.fit(own, outer({ height: 508, offsetTop: 336 })), above(788));
});

test('zooming with two fingers does not resize the terminal', () => {
    assert.deepEqual(api.fit(own, outer({ height: 422, scale: 2 })), full(788));
    assert.deepEqual(api.fit(own, outer({ height: 422, scale: 2, offsetTop: 300 })), full(788));
    // Without an outer window its own viewport shrinks.
    assert.deepEqual(api.fit({ height: 394, scale: 2 }, null), full(788));
});

test('zoomed in with the keyboard open: the same height as unzoomed, wherever one looks', () => {
    for (const offsetTop of [0, 60, 254, 590]) {
        assert.deepEqual(api.fit(own, outer({ height: 254, scale: 2, offsetTop })), above(452), `at ${offsetTop}`);
    }
});

test('a panel further down a dashboard is not cut without a keyboard', () => {
    const card = { height: 600, scale: 1 };
    assert.deepEqual(api.fit(card, outer({ frameTop: 300 })), full(600));
    assert.deepEqual(api.fit(card, outer({ frameTop: 300, height: 508 })), above(208));
    // The keyboard does not reach it: nothing to cut.
    assert.deepEqual(api.fit({ height: 200, scale: 1 }, outer({ frameTop: 100, height: 508 })), full(200));
});

test('too little room above the keyboard: the full height, not a useless rest', () => {
    assert.deepEqual(api.fit({ height: 334, scale: 1 }, outer({ height: 170, windowHeight: 390 })), full(334));
});

test('useless numbers', () => {
    assert.equal(api.fit({ height: 80, scale: 1 }, null), null, 'keep the height there is');
    assert.equal(api.fit({ height: NaN, scale: 1 }, null), null);
    assert.deepEqual(api.fit(own, outer({ height: NaN })), full(788));
    assert.deepEqual(api.fit(own, outer({ height: 508, frameTop: undefined })), full(788));
    assert.deepEqual(api.fit({ height: 788 }, outer({ height: 508, scale: undefined })), above(452), 'no scale means 1');
});

// --- finding the outermost window ---

function fakeViewport(values) {
    const listeners = [];
    return Object.assign({
        height: 844, offsetTop: 0, scale: 1, listeners,
        addEventListener(type, fn) { listeners.push([type, fn]); },
        removeEventListener(type, fn) {
            const at = listeners.findIndex(([t, f]) => t === type && f === fn);
            if (at !== -1) listeners.splice(at, 1);
        },
        fire(type) { for (const [t, fn] of [...listeners]) if (t === type) fn({}); },
    }, values);
}

function topWindow(extra) {
    const win = Object.assign({
        innerHeight: 844, visualViewport: fakeViewport(),
        document: { documentElement: { clientHeight: 844 } },
    }, extra);
    win.parent = win;
    return win;
}

function framedWindow(parent, top, clientTop) {
    const frames = [];
    const listeners = {};
    return {
        parent, visualViewport: fakeViewport({ height: 788 }), listeners,
        frameElement: { clientTop, getBoundingClientRect: () => ({ top }) },
        requestAnimationFrame(fn) { frames.push(fn); return frames.length; },
        nextFrame() { for (const fn of frames.splice(0)) fn(); },
        addEventListener(type, fn) { listeners[type] = fn; },
        removeEventListener(type) { delete listeners[type]; },
    };
}

test('outerViewport: the outermost window and where this frame starts in it', () => {
    const top = topWindow();
    const frame = framedWindow(top, 56, 0);
    const got = api.outerViewport(frame);
    assert.equal(got.viewport, top.visualViewport);
    delete got.viewport;
    assert.deepEqual(got, { height: 844, offsetTop: 0, scale: 1, windowHeight: 844, frameTop: 56 });
    // Two frames deep, one with a border.
    assert.equal(api.outerViewport(framedWindow(frame, 10, 2)).frameTop, 68);
});

test('outerViewport: iOS shrinks innerHeight while zoomed, the page does not', () => {
    assert.equal(api.outerViewport(framedWindow(topWindow({ innerHeight: 422 }), 56, 0)).windowHeight, 844);
    assert.equal(api.outerViewport(framedWindow(topWindow({ document: null }), 56, 0)).windowHeight, 844);
});

test('outerViewport: null when there is none to ask', () => {
    assert.equal(api.outerViewport(topWindow()), null, 'this page is the outermost window');
    assert.equal(api.outerViewport(framedWindow(topWindow({ visualViewport: null }), 56, 0)), null);
    const foreign = framedWindow(topWindow(), 56, 0);
    foreign.frameElement = null;
    assert.equal(api.outerViewport(foreign), null, 'another origin: no frame element');
    const denied = framedWindow(topWindow(), 56, 0);
    Object.defineProperty(denied, 'frameElement', { get() { throw new Error('SecurityError'); } });
    assert.equal(api.outerViewport(denied), null, 'another origin: access throws');
});

// --- listening ---

test('watch: many events in one frame, one call', () => {
    const top = topWindow();
    const frame = framedWindow(top, 56, 0);
    let calls = 0;
    api.watch(frame, () => { calls++; });
    for (let i = 0; i < 5; i++) { top.visualViewport.fire('scroll'); frame.visualViewport.fire('resize'); }
    assert.equal(calls, 0);
    frame.nextFrame();
    assert.equal(calls, 1);
    top.visualViewport.fire('resize');
    frame.nextFrame();
    assert.equal(calls, 2);
});

test('watch: nothing stays behind at the outer window, which outlives the panel', () => {
    const top = topWindow();
    for (let visit = 0; visit < 4; visit++) {
        const frame = framedWindow(top, 56, 0);
        api.watch(frame, () => {});
        assert.equal(top.visualViewport.listeners.length, 2, `visit ${visit}`);
        frame.listeners.pagehide({ persisted: false });
        assert.equal(top.visualViewport.listeners.length, 0, `visit ${visit}`);
    }
    // The browser may show a kept page again: it goes on listening.
    const kept = framedWindow(top, 56, 0);
    const stop = api.watch(kept, () => {});
    kept.listeners.pagehide({ persisted: true });
    assert.equal(top.visualViewport.listeners.length, 2);
    stop();
    stop();
    assert.equal(top.visualViewport.listeners.length, 0);
});

test('watch: a kept page that is shown again measures anew', () => {
    const frame = framedWindow(topWindow(), 56, 0);
    let calls = 0;
    const stop = api.watch(frame, () => { calls++; });
    frame.listeners.pageshow({ persisted: false });
    frame.nextFrame();
    assert.equal(calls, 0, 'the first showing is no reason');
    frame.listeners.pageshow({ persisted: true });
    frame.nextFrame();
    assert.equal(calls, 1, 'the keyboard may have closed meanwhile');
    stop();
    assert.deepEqual(frame.listeners, {});
});

test('watch: no call after the teardown', () => {
    const frame = framedWindow(topWindow(), 56, 0);
    let calls = 0;
    const stop = api.watch(frame, () => { calls++; });
    frame.visualViewport.fire('resize');
    stop();
    frame.nextFrame();
    assert.equal(calls, 0);
});

test('watch: works without an outer window and never throws', () => {
    const alone = topWindow({ requestAnimationFrame: (fn) => fn(), addEventListener() {}, removeEventListener() {} });
    let calls = 0;
    api.watch(alone, () => { calls++; });
    alone.visualViewport.fire('resize');
    assert.equal(calls, 1);

    const top = topWindow();
    top.visualViewport.addEventListener = () => { throw new Error('SecurityError'); };
    top.visualViewport.removeEventListener = () => { throw new Error('SecurityError'); };
    const frame = framedWindow(top, 56, 0);
    const stop = api.watch(frame, () => {});
    assert.equal(frame.visualViewport.listeners.length, 2);
    stop();
    assert.equal(frame.visualViewport.listeners.length, 0);
});
