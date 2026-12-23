/**
 * How high the panel may be while the on-screen keyboard is open. Numbers and
 * listeners only, index.html applies them; testable in Node
 * (tests/test-viewport-fit.js).
 *
 * The keyboard shrinks the visual viewport and leaves 100vh alone. In Home
 * Assistant this page is the ingress iframe, and iOS (and Chromium by default)
 * tell only the outermost window: the frame's own visual viewport keeps its full
 * height, so prompt and key bar were behind the keyboard until a key was
 * pressed. Ingress has Home Assistant's origin, so the outermost window can be
 * asked. Idea: Neil Sleightholm (ESJavadex/claude-code-ha#50); taking the
 * listeners off again, one update per frame and the fallback below MIN_HEIGHT:
 * owine (owine/claude-terminal-home-assistant#434).
 *
 * Not done: scrolling the outer window back up. That would move Home Assistant.
 */
(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.ClaudeViewportFit = api;
    }
})(typeof self !== 'undefined' ? self : null, function () {
    'use strict';

    // Less is either a value from the middle of iOS's animation, or no room for
    // a terminal at all (landscape with the keyboard open).
    var MIN_HEIGHT = 120;
    // Rounding must not look like a keyboard.
    var SLACK = 1;
    var ZOOM_SLACK = 0.01;

    function usable(n) {
        return typeof n === 'number' && isFinite(n);
    }

    /**
     * The outermost window's visible part, and where `win` starts in it. Null
     * when `win` is that window or a frame around it has another origin: then
     * frameElement is null and everything else throws. A snapshot, except
     * `viewport`, which is there to listen to.
     */
    function outerViewport(win) {
        try {
            var current = win;
            var frameTop = 0;
            while (current.parent !== current) {
                var frame = current.frameElement;
                if (!frame) return null;
                frameTop += frame.getBoundingClientRect().top + (frame.clientTop || 0);
                current = current.parent;
            }
            var viewport = current.visualViewport;
            if (current === win || !viewport) return null;
            var page = current.document && current.document.documentElement;
            return {
                viewport: viewport,
                height: viewport.height,
                offsetTop: viewport.offsetTop,
                scale: viewport.scale,
                // iOS may shrink innerHeight while zoomed in; the page's own
                // height stays, and a keyboard is measured against that.
                windowHeight: Math.max(current.innerHeight, (page && page.clientHeight) || 0),
                frameTop: frameTop
            };
        } catch (err) {
            return null;
        }
    }

    /**
     * The panel's height, and whether it ends at a keyboard. Null: keep the
     * height there is. own: this page's visual viewport; outer: outerViewport().
     *
     * Height times scale is the visible part without the zoom. Only a keyboard
     * makes that smaller than the window. Comparing the height alone, as both
     * models do, also resizes the terminal when someone zooms in, and wraps the
     * text they want to read. Without a keyboard nothing is cut: the panel may
     * be a card further down a dashboard.
     */
    function fit(own, outer) {
        var height = own.height * (own.scale || 1);
        if (!usable(height) || height < MIN_HEIGHT) return null;
        var scale = (outer && outer.scale) || 1;
        if (outer && outer.height * scale < outer.windowHeight - SLACK) {
            // Zoomed in, the visible part moves with every finger; the terminal
            // would be refitted all the way. So the unzoomed height counts then.
            var bottom = scale > 1 + ZOOM_SLACK ? outer.height * scale : outer.offsetTop + outer.height;
            var room = bottom - outer.frameTop;
            if (usable(room) && room >= MIN_HEIGHT && room <= height) {
                return { height: room, aboveKeyboard: true };
            }
        }
        return { height: height, aboveKeyboard: false };
    }

    /**
     * Calls handler when the visible part changes, at most once per frame drawn.
     * Returns a function that ends it. The outermost window outlives this one:
     * Home Assistant drops the iframe when the panel is left and makes a new one
     * next time, so the listeners have to go with the page. Except when the
     * browser keeps the whole page to show it again (persisted).
     */
    function watch(win, handler) {
        var outer = outerViewport(win);
        var viewports = [win.visualViewport, outer && outer.viewport].filter(Boolean);
        var waiting = false;
        var ended = false;

        function changed() {
            if (waiting || ended) return;
            waiting = true;
            win.requestAnimationFrame(function () {
                waiting = false;
                if (!ended) handler();
            });
        }

        // The outer window may have become another origin's: never throw.
        function each(method) {
            viewports.forEach(function (viewport) {
                ['resize', 'scroll'].forEach(function (type) {
                    try { viewport[method](type, changed); } catch (err) { /* see above */ }
                });
            });
        }

        function stop() {
            if (ended) return;
            ended = true;
            each('removeEventListener');
            win.removeEventListener('pagehide', onPageHide);
            win.removeEventListener('pageshow', onPageShow);
        }

        function onPageHide(event) {
            if (!event.persisted) stop();
        }

        // While it was kept, the page missed whatever the keyboard did.
        function onPageShow(event) {
            if (event.persisted) changed();
        }

        each('addEventListener');
        win.addEventListener('pagehide', onPageHide);
        win.addEventListener('pageshow', onPageShow);
        return stop;
    }

    return { outerViewport: outerViewport, fit: fit, watch: watch };
});
