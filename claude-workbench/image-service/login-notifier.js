'use strict';

/**
 * Claude's login link as a Home Assistant notification.
 *
 * The link stands in the terminal, wrapped over several rows; on a phone it is
 * hard to get out of there. While Claude waits for a login, this posts the link
 * as a persistent notification and takes it back when the login is done or
 * given up.
 *
 * A link works only for the Claude that printed it. So a link counts while it
 * is on the visible screen of a pane with Claude in the foreground, and only
 * then. Not looked for: links in the scrollback (used ones stay there).
 *
 * Every signed-in Home Assistant user sees persistent notifications. The link
 * holds no credentials, and its code has to be typed into this terminal; the
 * option login_notification turns it off. The link is never logged.
 *
 * The idea and what it has to get right come from heman22union (heytcass/
 * home-assistant-addons#124), Tom Cassady (#130: clear the old one at start),
 * nsleigh (ESJavadex/claude-code-ha@6bf26105, #86: also while logged in),
 * ESJavadex (@bf566805: no incomplete links) and owine (owine/
 * claude-terminal-home-assistant#416, #593: in the panel's service, with the
 * panel's own link rebuild, taken back when the login screen is gone). Not
 * adopted: reading the credentials file for the login's expiry. That it changed
 * is enough, and stat says so without opening it.
 * tests/test-login-notifier.js, tests/ci-boot-smoke.sh.
 */

const fs = require('fs');
const path = require('path');
const { claudeInForeground, runTmux } = require('./auto-continue');
const { loginLinkOnScreen } = require('./public/terminal-clipboard');

const NOTIFICATION_ID = 'claude_workbench_login';
const SESSION = 'claude';
const POLL_MS = 5000;
const SECOND_LOOK_MS = 2000;        // a link just seen for the first time
const GONE_AFTER = 3;               // looks without the link before it is taken back
const REQUEST_TIMEOUT_MS = 10000;

function message(url) {
    // isLoginLink allows no character that could end the Markdown link or the
    // code span.
    return `[Open the Claude login page](${url})\n\n` +
        'After signing in, paste the code it shows into the Claude Workbench terminal. ' +
        'The link only works for the login waiting there now.\n\n' +
        `If it does not open, copy it:\n\n\`${url}\``;
}

function createLoginNotifier(options = {}) {
    const enabled = options.enabled ?? process.env.LOGIN_NOTIFICATION === 'true';
    const token = options.token ?? process.env.SUPERVISOR_TOKEN;
    const supervisorUrl = options.supervisorUrl || 'http://supervisor';
    const credentialsFile = options.credentialsFile ||
        path.join(process.env.HOME || '/data/home', '.claude', '.credentials.json');
    const tmux = options.tmux || runTmux;
    const foreground = options.foreground || ((pid) => claudeInForeground('/proc', pid));
    const request = options.fetch || fetch;
    const stat = options.stat || fs.statSync;
    const requestTimeoutMs = options.requestTimeoutMs || REQUEST_TIMEOUT_MS;
    const writeLog = options.log || ((line) => console.log(`[login-notification] ${line}`));

    // Home Assistant keeps notifications when the app restarts. One may be up
    // that this process knows nothing of: at start, and after a post without
    // an answer.
    let leftover = true;
    let candidate = null;       // { url, login }: seen once, or not posted yet
    let shown = null;           // { url, login }: the notification that is up
    let missing = 0;            // looks in a row without shown.url
    let failing = false;        // logged once until a request works again
    const used = new Set();     // links whose login went through

    function log(line) {
        try { writeLog(line); } catch { /* the log must not stop the work */ }
    }

    async function call(service, body) {
        let failure = null;
        try {
            const res = await request(`${supervisorUrl}/core/api/services/persistent_notification/${service}`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ notification_id: NOTIFICATION_ID, ...body }),
                signal: AbortSignal.timeout(requestTimeoutMs)
            });
            if (!res.ok) failure = `HTTP ${res.status}`;
            // An unread body keeps the connection open.
            if (res.body) await res.body.cancel();
        } catch (err) {
            // Only the kind of error: its text may quote the request.
            failure = failure || (err && err.name) || 'error';
        }
        if (failure && !failing) {
            log(`Home Assistant did not take the request (${failure}); trying again`);
        }
        failing = failure !== null;
        return failure === null;
    }

    // Changes with every saved login. '' without a file, null when it cannot be
    // told. Only stat: the file holds the tokens.
    function savedLogin() {
        try {
            const { ino, size, mtimeMs } = stat(credentialsFile);
            return `${ino}/${size}/${mtimeMs}`;
        } catch (err) {
            return err && err.code === 'ENOENT' ? '' : null;
        }
    }

    // The login links on the visible screens, none twice.
    async function linksOnScreen() {
        const links = new Set();
        const list = await tmux(['list-panes', '-s', '-t', `=${SESSION}`, '-F',
            '#{pane_id} #{pane_pid} #{pane_width}']);
        for (const line of list.split('\n')) {
            const [, id, pid, width] = /^(%\d+) (\d+) (\d+)$/.exec(line.trim()) || [];
            if (!id || !foreground(Number(pid))) continue;
            const screen = await tmux(['capture-pane', '-p', '-t', id]);
            const url = loginLinkOnScreen(screen.split('\n'), Number(width));
            if (url && !used.has(url)) links.add(url);
        }
        return links;
    }

    async function takeBack(reason) {
        if (!await call('dismiss')) return; // shown stays, so the next look repeats it
        shown = null;
        missing = 0;
        log(`Removed the login notification (${reason})`);
    }

    async function look() {
        const login = savedLogin();
        if (shown && shown.login === null) shown.login = login; // nothing to compare with yet
        if (shown && login && login !== shown.login) used.add(shown.url);
        if (shown && used.has(shown.url)) await takeBack('login saved');

        let links;
        try {
            links = await linksOnScreen();
        } catch {
            links = new Set(); // no session (any more), or tmux did not answer
        }

        if (shown && links.has(shown.url)) {
            missing = 0;
            candidate = null;
            return POLL_MS;
        }
        if (shown) missing++;

        const url = [...links].pop();
        if (!url) {
            candidate = null;
            if (shown && missing >= GONE_AFTER) await takeBack('the link is no longer on screen');
            else if (!shown && leftover) leftover = !await call('dismiss');
            return POLL_MS;
        }
        // Twice the same before it is posted: one look may fall into the
        // middle of a redraw or a resize.
        if (!candidate || candidate.url !== url) {
            candidate = { url, login };
            return SECOND_LOOK_MS;
        }
        // Same ID: replaces a notification that is still up.
        if (await call('create', { title: 'Claude Code login', message: message(url) })) {
            shown = candidate;
            candidate = null;
            missing = 0;
            leftover = false;
            log('Posted the login link as a Home Assistant notification');
        } else {
            leftover = true; // it may have arrived all the same
        }
        return POLL_MS;
    }

    // One look. Resolves to the milliseconds until the next one, null for none.
    // Never rejects: an unhandled rejection would end the image service, and
    // the panel with it.
    async function poll() {
        try {
            if (!token) return null; // no Supervisor: a local run
            if (enabled) return await look();
            leftover = !await call('dismiss');
            return leftover ? POLL_MS : null;
        } catch (err) {
            log(`check failed (${(err && err.name) || 'error'})`);
            return POLL_MS;
        }
    }

    // Each look starts after the one before has ended, so none overlap.
    function start() {
        poll().then((next) => {
            if (next !== null) setTimeout(start, next).unref();
        });
    }

    return { poll, start };
}

module.exports = { createLoginNotifier, REQUEST_TIMEOUT_MS };
