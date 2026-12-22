'use strict';

/**
 * Lets only Home Assistant ingress reach the image service.
 *
 * Every app on Home Assistant's internal Docker network can connect to port
 * 7680, and /terminal is a writable root shell with /config and the Supervisor
 * token. Ingress always connects from the Supervisor's fixed address
 * (supervisor/docker/network.py; developer docs, "Presenting your app":
 * "Only connections from 172.30.32.2 must be allowed"). Loopback stays open for
 * run.sh's readiness check.
 *
 * The peer address of the TCP connection decides. X-Ingress-Path and
 * X-Forwarded-For are written by the caller and prove nothing.
 *
 * After owine's fork (owine/claude-terminal-home-assistant#530) and
 * heytcass/home-assistant-addons@1addeb33.
 * Tests: tests/test-ingress-guard.js, tests/test-image-service.js.
 */

const INGRESS_ADDRESS = '172.30.32.2';
const REFUSED_TEXT = 'Only Home Assistant ingress may connect to this app.';
const LOG_INTERVAL_MS = 60_000;
const MAX_LOGGED_ADDRESSES = 256;

// The Supervisor gives every app at least one of these and offers no way to set
// others, so a run without any of them is a local `podman run`.
const SUPERVISOR_VARIABLES = ['SUPERVISOR_TOKEN', 'HASSIO_TOKEN', 'SUPERVISOR_SOCKET'];

function normalize(address) {
    return String(address || '').replace(/^::ffff:/i, '');
}

function createIngressGuard({ env = process.env, log = console.warn, now = Date.now } = {}) {
    // Local runs connect from the container network's gateway. Tying the switch
    // to a missing Supervisor keeps it from opening a real installation, even if
    // the variable ends up in the image by mistake.
    let anyClient = false;
    if (env.DEV_ALLOW_ANY_CLIENT === '1') {
        if (SUPERVISOR_VARIABLES.some((name) => env[name])) {
            log('DEV_ALLOW_ANY_CLIENT is ignored: the app runs under a Supervisor');
        } else {
            anyClient = true;
            log('DEV_ALLOW_ANY_CLIENT=1: every client may open the terminal, a root shell');
        }
    }

    // address -> { since, suppressed }. Limited, so a client that keeps changing
    // its address cannot grow the map; a Map iterates in insertion order.
    const refused = new Map();

    function logRefused(address) {
        const entry = refused.get(address);
        if (entry && now() - entry.since < LOG_INTERVAL_MS) {
            entry.suppressed++;
            return;
        }
        const more = entry?.suppressed ? ` (${entry.suppressed} more since the last message)` : '';
        log(`Refused a connection from ${address || 'unknown address'}: ` +
            `only Home Assistant ingress may connect${more}`);
        refused.delete(address);
        refused.set(address, { since: now(), suppressed: 0 });
        if (refused.size > MAX_LOGGED_ADDRESSES) {
            refused.delete(refused.keys().next().value);
        }
    }

    function allowed(remoteAddress) {
        if (anyClient) return true;
        const address = normalize(remoteAddress);
        return address === INGRESS_ADDRESS || address === '::1' ||
            /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(address);
    }

    function middleware(req, res, next) {
        if (allowed(req.socket.remoteAddress)) return next();
        logRefused(normalize(req.socket.remoteAddress));
        res.status(403).type('text/plain').send(REFUSED_TEXT);
    }

    /** true: hand the socket on. false: it was answered with 403 and closed. */
    function upgrade(req, socket) {
        if (allowed(socket.remoteAddress)) return true;
        logRefused(normalize(socket.remoteAddress));
        // An upgraded socket has no error listener of its own: a client that
        // resets the connection here would end the whole service.
        socket.on('error', () => {});
        try {
            socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n' +
                `Content-Type: text/plain\r\nContent-Length: ${Buffer.byteLength(REFUSED_TEXT)}\r\n\r\n` +
                REFUSED_TEXT, () => socket.destroy());
        } catch {
            socket.destroy();
        }
        return false;
    }

    return { allowed, middleware, upgrade };
}

module.exports = { createIngressGuard };
