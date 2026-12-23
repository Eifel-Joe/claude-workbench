/**
 * The text field above the phone key bar: sending, the draft, and undoing the
 * scrolling iOS does. index.html has the page around it; testable in Node
 * (tests/test-compose-field.js).
 *
 * xterm.js turns autocorrection and capital letters off on its hidden input and
 * keeps most characters out of it, so a phone's keyboard cannot work there as in
 * other apps. Turning them on does not help: xterm.js then sends text twice
 * (xtermjs/xterm.js#6060, xtermjs/xterm.js#6078). A field of our own can.
 *
 * Sending as one cleaned paste, and keeping the text when the terminal is not
 * ready: owine (owine/claude-terminal-home-assistant#589). Putting the windows
 * around the panel back: Neil Sleightholm (ESJavadex/claude-code-ha#88).
 */
(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.ClaudeComposeField = api;
    }
})(typeof self !== 'undefined' ? self : null, function () {
    'use strict';

    var LOOK_EVERY_MS = 50;
    var LOOK_FOR_MS = 3000;
    var ENTER_AFTER_MS = 100;
    // The end of the text is what stands at the cursor; this much tells it from
    // anything else on the screen.
    var TAIL_LENGTH = 20;
    // Claude Code shows this for more than 800 characters or three lines.
    var PLACEHOLDER = '[Pastedtext#';

    // Home Assistant and every app's panel share one storage.
    var OPEN_KEY = 'claude-workbench.compose-open';
    var DRAFT_KEY = 'claude-workbench.compose-draft';

    // Without blanks, because programs wrap and indent; without marks and
    // joiners, because tmux and xterm.js keep those differently.
    function comparable(text) {
        return String(text).normalize('NFC').replace(/[\s\p{Mark}\p{Cf}]+/gu, '');
    }

    function count(text, part) {
        return text.split(part).length - 1;
    }

    /**
     * Whether text shows up on the screen `after`, compared with `before`. More
     * often than before, not just somewhere: the same answer may already stand
     * above.
     */
    function hasArrived(before, after, text) {
        var tail = Array.from(comparable(text)).slice(-TAIL_LENGTH).join('');
        if (!tail) return false;
        var was = comparable(before);
        var is = comparable(after);
        return count(is, tail) > count(was, tail) || count(is, PLACEHOLDER) > count(was, PLACEHOLDER);
    }

    /**
     * send(text) pastes the text, waits until the terminal shows it, and only
     * then presses Enter. Resolves to 'sent', 'empty', 'busy', 'no-terminal' or
     * 'not-shown'; only after 'sent' the text has gone out.
     *
     * Writing takes a while, and meanwhile Claude may have opened a menu, or the
     * connection may be gone. Enter would then confirm the menu's choice, or the
     * text would be lost without a word. Claude's menus do not show what is
     * pasted (measured with /model, Claude Code 2.1.355), so looking at the
     * screen tells. Not done: reading the menus themselves, they change with
     * every release.
     *
     * options: getTerm(), readScreen(), sanitize(text), wait(ms) -> Promise
     */
    function createSender(options) {
        var getTerm = options.getTerm;
        var busy = false;

        function look(term, before, text, waited) {
            if (waited >= LOOK_FOR_MS) return Promise.resolve('not-shown');
            return options.wait(LOOK_EVERY_MS).then(function () {
                if (getTerm() !== term) return 'not-shown'; // reloaded, text gone
                if (!hasArrived(before, options.readScreen(), text)) {
                    return look(term, before, text, waited + LOOK_EVERY_MS);
                }
                return options.wait(ENTER_AFTER_MS).then(function () {
                    if (getTerm() !== term) return 'not-shown';
                    term.input('\r', true);
                    return 'sent';
                });
            });
        }

        return function send(text) {
            if (busy) return Promise.resolve('busy');
            var clean = options.sanitize(text).replace(/\s+$/, '');
            if (!clean) return Promise.resolve('empty');
            var term = getTerm();
            var before;
            try {
                before = options.readScreen();
                term.paste(clean);
            } catch (err) {
                return Promise.resolve('no-terminal'); // no term yet, or half gone
            }
            busy = true;
            return look(term, before, clean, 0).catch(function () {
                return 'not-shown';
            }).then(function (result) {
                busy = false;
                return result;
            });
        };
    }

    /** What to leave in the field: the part typed after `sent` went out. */
    function remaining(value, sent) {
        return value.slice(0, sent.length) === sent
            ? value.slice(sent.length).replace(/^\s+/, '')
            : value;
    }

    /**
     * Whether the field is open (local: this browser) and its draft (session:
     * until the tab or app is closed; a draft can hold anything, so it does not
     * stay). Without storage nothing is remembered.
     */
    function createMemory(options) {
        function read(storage, key) {
            try {
                return storage.getItem(key);
            } catch (err) {
                return null;
            }
        }

        function write(storage, key, value) {
            try {
                if (value) storage.setItem(key, value);
                else storage.removeItem(key);
            } catch (err) { /* none, full or refused */ }
        }

        return {
            isOpen: function () { return read(options.local, OPEN_KEY) === '1'; },
            setOpen: function (open) { write(options.local, OPEN_KEY, open ? '1' : ''); },
            draft: function () { return read(options.session, DRAFT_KEY) || ''; },
            setDraft: function (text) { write(options.session, DRAFT_KEY, text); }
        };
    }

    /**
     * Where this window and those around it are scrolled to. When a field gets
     * the focus, iOS scrolls all of them to show it, Home Assistant's own page
     * included, and nothing scrolls them back.
     */
    function scrollPositions(win) {
        var positions = [];
        try {
            for (var current = win; ; current = current.parent) {
                positions.push({ win: current, x: current.scrollX, y: current.scrollY });
                if (current.parent === current) break;
            }
        } catch (err) { /* another origin: as far as it goes */ }
        return positions;
    }

    function restoreScroll(positions) {
        positions.forEach(function (position) {
            try {
                var win = position.win;
                if (win.scrollX !== position.x || win.scrollY !== position.y) {
                    win.scrollTo(position.x, position.y);
                }
            } catch (err) { /* gone meanwhile */ }
        });
    }

    return {
        hasArrived: hasArrived,
        createSender: createSender,
        remaining: remaining,
        createMemory: createMemory,
        scrollPositions: scrollPositions,
        restoreScroll: restoreScroll
    };
});
