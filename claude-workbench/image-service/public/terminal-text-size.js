/**
 * The terminal's text size, kept per browser. The Aa button in index.html uses
 * it; testable in Node (tests/test-terminal-text-size.js).
 *
 * ttyd's `--client-option fontSize` would give every browser the same size: what
 * reads well on a 4K screen leaves a phone with a few columns. The browser's
 * zoom enlarges Home Assistant as well. So the size is set on xterm.js in this
 * browser only. ttyd exposes the terminal as window.term and its fit addon as
 * term.fit(), which also tells tmux the new number of columns.
 *
 * Idea and limits: Thomas Maimann Andersen (ESJavadex/claude-code-ha#102) and
 * owine (owine/claude-terminal-home-assistant#662).
 */
(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.ClaudeTerminalTextSize = api;
    }
})(typeof self !== 'undefined' ? self : null, function () {
    'use strict';

    // Home Assistant and every app's panel share one storage (ingress has Home
    // Assistant's origin), so the name says whose size it is.
    var STORAGE_KEY = 'claude-workbench.terminal-font-size';
    var DEFAULT_SIZE = 13; // ttyd's own
    var MIN_SIZE = 8;
    var MAX_SIZE = 32;

    function clamp(size) {
        var n = Math.round(Number(size));
        if (!isFinite(n)) return DEFAULT_SIZE;
        return Math.min(MAX_SIZE, Math.max(MIN_SIZE, n));
    }

    /** The browser's storage, or null where even looking at it is refused. */
    function browserStorage(win, kind) {
        try {
            return win[kind || 'localStorage'] || null;
        } catch (err) {
            return null;
        }
    }

    /**
     * onChange(size) runs at once and after every change. Without storage the
     * size lasts until the page reloads.
     */
    function create(options) {
        var storage = options.storage;
        var onChange = options.onChange || function () {};
        var log = options.log || function () { console.error.apply(console, arguments); };
        var term = null;
        var size = load();

        function load() {
            var saved = null;
            try {
                saved = storage && storage.getItem(STORAGE_KEY);
            } catch (err) { /* refused */ }
            return saved ? clamp(saved) : DEFAULT_SIZE;
        }

        function save() {
            try {
                // The default is not kept, so a new default reaches everyone
                // who never chose a size.
                if (size === DEFAULT_SIZE) storage.removeItem(STORAGE_KEY);
                else storage.setItem(STORAGE_KEY, String(size));
            } catch (err) { /* none or refused */ }
        }

        // Never throws: attach() runs while the page sets the terminal up.
        function apply() {
            if (!term || !term.options || term.options.fontSize === size) return;
            try {
                term.options.fontSize = size;
                term.fit();
            } catch (err) {
                log('Could not set the terminal text size:', err);
            }
        }

        function set(next) {
            next = clamp(next);
            if (next === size) return;
            size = next;
            save();
            apply();
            onChange(size);
        }

        onChange(size);

        return {
            size: function () { return size; },
            step: function (delta) { set(size + delta); },
            reset: function () { set(DEFAULT_SIZE); },
            /** For every new terminal: a reconnect reloads ttyd's frame. */
            attach: function (next) {
                term = next;
                apply();
            }
        };
    }

    return {
        create: create,
        browserStorage: browserStorage,
        MIN_SIZE: MIN_SIZE,
        MAX_SIZE: MAX_SIZE
    };
});
