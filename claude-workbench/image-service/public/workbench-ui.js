/**
 * Small panel helpers, loaded by index.html and testable in Node
 * (tests/test-workbench-ui.js).
 *
 * Shift+Enter: Claude Code's /terminal-setup cannot configure ttyd in a
 * browser, so Shift+Enter sent a plain CR and submitted. Claude Code treats
 * backslash + CR as "newline, don't submit" in any terminal (in bash it is a
 * line continuation), so Shift+Enter sends that instead (mattbsea's fork,
 * commit 6e44e41f). A capture listener on the ttyd frame's window runs before
 * xterm.js, like the Ctrl+V handler in index.html; ttyd's own key handler slot
 * stays untouched. term.input() is xterm.js 5.4 (bundled with ttyd 1.7.7): it
 * goes out exactly like typed keys, unlike term.paste(), which would wrap the
 * text in bracketed-paste markers.
 *
 * Phone key bar: Esc, arrows, Enter, Shift+Tab and a guarded Ctrl+C, sent the
 * same way (installKeyBar). Holding Ctrl+C quits Claude.
 */
(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.ClaudeWorkbenchUi = api;
    }
})(typeof self !== 'undefined' ? self : null, function () {
    'use strict';

    var INSTALL_FLAG = '__claudeShiftEnterInstalled';

    function isShiftEnter(e) {
        return e.type === 'keydown' && e.key === 'Enter' && e.shiftKey &&
            !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing;
    }

    /** Install the Shift+Enter handler on the ttyd frame's window, once. */
    function installShiftEnter(win) {
        if (!win || win[INSTALL_FLAG]) return false;
        win[INSTALL_FLAG] = true;
        win.addEventListener('keydown', function (e) {
            if (!isShiftEnter(e)) return;
            var term = win.term;
            if (!term || typeof term.input !== 'function') return; // plain Enter then
            e.preventDefault();
            e.stopImmediatePropagation();
            term.input('\\\r', true);
        }, true);
        return true;
    }

    /**
     * Label for the auto-continue button from GET /auto-continue (null when
     * that failed). formatTime turns an ISO time into the viewer's HH:MM.
     */
    function autoContinueLabel(status, formatTime) {
        if (!status || typeof status.enabled !== 'boolean') {
            return { text: 'Auto-continue: ?', short: '?', on: false,
                title: 'Auto-continue after a usage limit: state unknown' };
        }
        if (!status.enabled) {
            return { text: 'Auto-continue: off', short: 'off', on: false,
                title: 'Auto-continue after a usage limit is off - click to switch it on' };
        }
        var next = (status.scheduled || [])[0];
        if (next) {
            var time = formatTime(next.at);
            return { text: 'Continue ' + time, short: time, on: true,
                title: 'Sends "continue" at ' + time + ' - click to switch auto-continue off' };
        }
        return { text: 'Auto-continue: on', short: 'on', on: true,
            title: 'Auto-continue after a usage limit is on - click to switch it off' };
    }

    // Phone key bar (index.html #key-bar): what each key sends, as xterm.js
    // would for the real key. Arrows follow the terminal's cursor-key mode
    // (DECCKM): full-screen programs switch to the SS3 form, so it is read on
    // every tap (mattbsea's fork, commit ed215953).
    var KEY_SEQUENCES = {
        'esc': '\x1b',
        'up': '\x1b[A',
        'down': '\x1b[B',
        'enter': '\r',
        'shift-tab': '\x1b[Z',
        'ctrl-c': '\x03'
    };
    var APP_CURSOR_SEQUENCES = { 'up': '\x1bOA', 'down': '\x1bOB' };

    function keySequence(name, term) {
        if (!Object.prototype.hasOwnProperty.call(KEY_SEQUENCES, name)) return null;
        var appCursor = !!(term && term.modes && term.modes.applicationCursorKeysMode === true);
        if (appCursor && Object.prototype.hasOwnProperty.call(APP_CURSOR_SEQUENCES, name)) {
            return APP_CURSOR_SEQUENCES[name];
        }
        return KEY_SEQUENCES[name];
    }

    /**
     * Two Ctrl+C in a row quit Claude Code, which ends the tmux session; on a
     * phone a double tap is easy. Lets one through per window, counted from
     * the last one let through. mark() counts one that was sent without asking
     * (holding the key, see installKeyBar).
     */
    function createCtrlCGuard(now, windowMs) {
        var clock = now || Date.now;
        var span = windowMs === undefined ? 2000 : windowMs;
        var lastSent = null;
        function allow() {
            var t = clock();
            if (lastSent !== null && t - lastSent < span) return false;
            lastSent = t;
            return true;
        }
        allow.mark = function () { lastSent = clock(); };
        return allow;
    }

    var KEYBAR_FLAG = '__claudeKeyBarInstalled';
    var LOCKED_LABEL = 'Ctrl+C, locked, wait a moment';

    /**
     * Wire the phone key bar. getTerm is asked on every tap: the ttyd frame
     * reloads on reconnect and then has a new term. mousedown is cancelled so
     * the tap does not move the focus out of the terminal - that would close
     * the on-screen keyboard (and a tap with the keyboard closed must not open
     * it). pointerdown is left alone on purpose: cancelling it makes WebKit
     * (every iPhone browser) drop the click the tap would produce, so no key
     * arrives. Found and proven in a real browser by ESJavadex,
     * ESJavadex/claude-code-ha@ab961533; tests/browser covers it.
     *
     * Holding Ctrl+C for holdMs sends it twice, which quits an idle Claude (it
     * waits 800 ms for the second one) and leads to the session picker. A busy
     * Claude or an open dialog takes the two for itself; hold again then. Never
     * more than two: a third would reach the session picker and end that as well,
     * so the key and holding it stay locked for windowMs afterwards.
     * onBlocked runs when a tap was refused, to tell people about holding.
     */
    function installKeyBar(bar, getTerm, options) {
        if (!bar || bar[KEYBAR_FLAG]) return false;
        bar[KEYBAR_FLAG] = true;
        var opts = options || {};
        var windowMs = opts.ctrlCWindowMs === undefined ? 2000 : opts.ctrlCWindowMs;
        var allowCtrlC = createCtrlCGuard(opts.now, windowMs);
        var holdMs = opts.holdMs === undefined ? 1000 : opts.holdMs;
        var holdGapMs = opts.holdGapMs === undefined ? 250 : opts.holdGapMs;
        var clock = opts.now || Date.now;
        var later = opts.setTimeout || function (fn, ms) { return setTimeout(fn, ms); };
        var cancelLater = opts.clearTimeout || function (id) { clearTimeout(id); };
        var originalLabel = null;
        var lockCount = 0;

        function keyButton(target) {
            for (var el = target; el && el !== bar; el = el.parentNode) {
                if (el.dataset && el.dataset.key) return el;
            }
            return null;
        }

        function keepFocus(e) {
            if (keyButton(e.target)) e.preventDefault();
        }
        bar.addEventListener('mousedown', keepFocus);
        // iOS Safari applies :active only under a touch listener; without the
        // pressed look people tap twice, and ↑ / ↵ are not guarded. Passive and
        // empty: it must not cancel the click that follows.
        bar.addEventListener('touchstart', function () {}, { passive: true });

        function usableTerm() {
            var term = getTerm();
            return term && typeof term.input === 'function' ? term : null; // null: start page
        }

        // Screen readers read aria-label, not the visible "wait": say the key is
        // locked, and give back whatever label it had. The guard counts on the
        // clock, the restore on a timer; a throttled page can let the next tap
        // in before the timer fires. So the original is read only when the key
        // is not locked, and only the newest timer restores it.
        function lockKey(button, ms) {
            if (button.getAttribute('aria-disabled') !== 'true') {
                originalLabel = button.getAttribute('aria-label');
            }
            var lock = ++lockCount;
            button.textContent = 'wait';
            button.classList.add('key-wait');
            button.setAttribute('aria-disabled', 'true');
            button.setAttribute('aria-label', LOCKED_LABEL);
            later(function () {
                if (lock !== lockCount) return;
                button.textContent = '^C';
                button.classList.remove('key-wait');
                button.removeAttribute('aria-disabled');
                if (originalLabel === null) button.removeAttribute('aria-label');
                else button.setAttribute('aria-label', originalLabel);
            }, ms);
        }

        var hold = null;          // {button, timer} while a finger is on ^C
        var holdLockedUntil = 0;  // after holding: no third Ctrl+C
        // The click that belongs to a hold, or to a finger that left the key,
        // must not send another one. It comes right after pointerup, but not in
        // every browser, so a later click counts again (a screen reader's has no
        // pointerdown that could reset this).
        var swallowClickUntil = 0;
        var CLICK_FOLLOWS_MS = 500;

        function endHold(swallowClick) {
            if (!hold) return;
            cancelLater(hold.timer);
            hold.button.classList.remove('key-holding');
            hold = null;
            if (swallowClick) swallowClickUntil = Infinity;
        }

        function sendTwice(button) {
            endHold(true);
            var term = usableTerm();
            if (!term) return;
            holdLockedUntil = clock() + holdGapMs + windowMs;
            allowCtrlC.mark();
            lockKey(button, holdGapMs + windowMs);
            term.input(KEY_SEQUENCES['ctrl-c'], true);
            later(function () {
                // Another terminal by now: its Claude was not meant.
                if (usableTerm() !== term) return;
                allowCtrlC.mark();
                term.input(KEY_SEQUENCES['ctrl-c'], true);
            }, holdGapMs);
        }

        bar.addEventListener('pointerdown', function (e) {
            endHold(false);
            swallowClickUntil = 0;
            var button = keyButton(e.target);
            if (!button || button.dataset.key !== 'ctrl-c') return;
            if (!e.isPrimary || e.button !== 0 || clock() < holdLockedUntil) return;
            button.classList.add('key-holding');
            hold = { button: button, timer: later(function () { sendTwice(button); }, holdMs) };
        });
        // A touch keeps reporting to the key it started on, so leaving it has to
        // be measured; a mouse simply goes out.
        bar.addEventListener('pointermove', function (e) {
            if (!hold) return;
            var box = hold.button.getBoundingClientRect();
            if (e.clientX < box.left || e.clientX > box.right ||
                e.clientY < box.top || e.clientY > box.bottom) endHold(true);
        });
        bar.addEventListener('pointerout', function () { endHold(true); });
        bar.addEventListener('pointercancel', function () {
            endHold(false);
            swallowClickUntil = 0; // no click follows
        });
        bar.addEventListener('pointerup', function () {
            endHold(false);
            if (swallowClickUntil === Infinity) swallowClickUntil = clock() + CLICK_FOLLOWS_MS;
        });
        // Android opens a menu on a long press (iOS: -webkit-touch-callout).
        bar.addEventListener('contextmenu', function (e) { e.preventDefault(); });

        bar.addEventListener('click', function (e) {
            var button = keyButton(e.target);
            if (!button) return;
            var name = button.dataset.key;
            if (name === 'ctrl-c' && clock() < swallowClickUntil) {
                swallowClickUntil = 0;
                return;
            }
            var term = usableTerm();
            if (!term) return;
            var seq = keySequence(name, term);
            if (seq === null) return;
            if (name === 'ctrl-c') {
                if (!allowCtrlC()) {
                    if (opts.onBlocked && clock() >= holdLockedUntil) opts.onBlocked();
                    return;
                }
                lockKey(button, windowMs);
            }
            term.input(seq, true);
        });
        return true;
    }

    // What follows "Claude Workbench" in the panel header.
    function versionLabel(version) {
        return version ? ' ' + version : ' (local build)';
    }

    return {
        versionLabel: versionLabel,
        isShiftEnter: isShiftEnter,
        installShiftEnter: installShiftEnter,
        autoContinueLabel: autoContinueLabel,
        keySequence: keySequence,
        createCtrlCGuard: createCtrlCGuard,
        installKeyBar: installKeyBar
    };
});
