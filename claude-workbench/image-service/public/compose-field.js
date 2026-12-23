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
    // Enough to tell a stretch of the text from anything else on the screen.
    var PART_LENGTH = 20;
    // Claude Code shows these for more than 800 characters or three lines, and
    // for the path of an image.
    var PLACEHOLDERS = ['[Pastedtext#', '[Image#'];

    // Home Assistant and every app's panel share one storage.
    var OPEN_KEY = 'claude-workbench.compose-open';
    var DRAFT_KEY = 'claude-workbench.compose-draft';

    // Without blanks, because programs wrap and indent; without marks and
    // joiners, because tmux and xterm.js keep those differently.
    var IGNORED = /[\s\p{Mark}\p{Cf}]+/gu;
    // Not every terminal keeps emoji either; they count only if there is
    // nothing else.
    var EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}]+/gu;

    function comparable(text, withEmoji) {
        var plain = String(text).normalize('NFC').replace(IGNORED, '');
        return withEmoji ? plain : plain.replace(EMOJI, '');
    }

    /**
     * What stands on the terminal's screen, as [characters, look] pairs. The look
     * is the letters' colour: Claude Code suggests a text in grey, and typing the
     * same text replaces it.
     */
    function readScreen(term) {
        var buffer = term.buffer.active;
        var screen = [];
        for (var y = 0; y < term.rows; y++) {
            var line = buffer.getLine(buffer.viewportY + y);
            for (var x = 0; line && x < line.length; x++) {
                var cell = line.getCell(x);
                if (!cell) break;
                screen.push([cell.getChars(),
                    [cell.getFgColorMode(), cell.getFgColor(), cell.isDim() ? 'dim' : ''].join(':')]);
            }
        }
        return screen;
    }

    // How often each part (all of the same length) stands there in each look.
    function tally(screen, parts, length, withEmoji) {
        var text = '';
        var looks = [];
        screen.forEach(function (run) {
            var chars = comparable(run[0], withEmoji);
            text += chars;
            for (var i = 0; i < chars.length; i++) looks.push(run[1]);
        });
        var counts = new Map();
        for (var at = 0; at + length <= text.length; at++) {
            var part = text.substr(at, length);
            if (!parts.has(part)) continue;
            var key = looks[at] + ' ' + part;
            counts.set(key, (counts.get(key) || 0) + 1);
        }
        return counts;
    }

    function gained(before, after, parts, length, withEmoji) {
        var was = tally(before, parts, length, withEmoji);
        var more = false;
        tally(after, parts, length, withEmoji).forEach(function (count, key) {
            if (count > (was.get(key) || 0)) more = true;
        });
        return more;
    }

    /**
     * Whether text shows up on the screen `after`, compared with `before`. More
     * often than before, not just somewhere: the same answer may already stand
     * above. Any stretch of it will do: with the keyboard open the terminal is
     * low, and Claude Code then shows only the middle of a longer text. Looking
     * for its end alone missed those (measured at 7 to 9 rows).
     */
    function hasArrived(before, after, text) {
        if (PLACEHOLDERS.some(function (placeholder) {
            return gained(before, after, new Set([placeholder]), placeholder.length);
        })) return true;
        var withEmoji = !comparable(text);
        var wanted = comparable(text, withEmoji);
        if (!wanted) return false;
        var length = Math.min(PART_LENGTH, wanted.length);
        var parts = new Set();
        for (var i = 0; i + length <= wanted.length; i++) parts.add(wanted.substr(i, length));
        return gained(before, after, parts, length, withEmoji);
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
     * A text that did not show may still turn up, on a slow connection for
     * example. Sending it again then only presses Enter, or Claude would get it
     * twice. Short texts are pasted again: one of those on the screen may as well
     * be an older message.
     *
     * options: getTerm(), readScreen(term), sanitize(text), wait(ms) -> Promise
     */
    function createSender(options) {
        var getTerm = options.getTerm;
        var busy = false;
        var missing = null; // {term, before, text} of a paste that did not show

        function pressEnter(term) {
            return options.wait(ENTER_AFTER_MS).then(function () {
                if (getTerm() !== term) return 'not-shown';
                term.input('\r', true);
                missing = null;
                return 'sent';
            });
        }

        function turnedUp(term, text) {
            return missing && missing.term === term && missing.text === text &&
                comparable(text).length >= PART_LENGTH &&
                hasArrived(missing.before, options.readScreen(term), text);
        }

        function look(term, before, text, waited) {
            if (waited >= LOOK_FOR_MS) return Promise.resolve('not-shown');
            return options.wait(LOOK_EVERY_MS).then(function () {
                if (getTerm() !== term) return 'not-shown'; // reloaded, text gone
                if (!hasArrived(before, options.readScreen(term), text)) {
                    return look(term, before, text, waited + LOOK_EVERY_MS);
                }
                return pressEnter(term);
            });
        }

        return function send(text) {
            if (busy) return Promise.resolve('busy');
            var clean = options.sanitize(text).replace(/\s+$/, '');
            if (!clean) return Promise.resolve('empty');
            var term = getTerm();
            var late;
            try {
                late = turnedUp(term, clean);
                if (!late) {
                    missing = { term: term, before: options.readScreen(term), text: clean };
                    term.paste(clean);
                }
            } catch (err) {
                missing = null;
                return Promise.resolve('no-terminal'); // no term yet, or half gone
            }
            busy = true;
            return (late ? pressEnter(term) : look(term, missing.before, clean, 0)).catch(function () {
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
        readScreen: readScreen,
        hasArrived: hasArrived,
        createSender: createSender,
        remaining: remaining,
        createMemory: createMemory,
        scrollPositions: scrollPositions,
        restoreScroll: restoreScroll
    };
});
