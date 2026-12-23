// The text field for phones in the real panel (n81), inside an iframe as in Home
// Assistant. What no browser here can show: an iPhone's keyboard with its
// autocorrection, and iOS scrolling the page. The latter is done by hand below.
import assert from 'node:assert/strict';
import playwright from 'playwright';
import { startPanel, withEngines } from './panel-server.mjs';

const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const panel = await startPanel();

await withEngines(playwright, async (browser, engine) => {
    const errors = [];
    const ready = async (page) => {
        page.panel = await (await page.waitForSelector('#panel')).contentFrame();
        await page.panel.waitForFunction(() =>
            document.getElementById('terminal-frame').contentWindow?.term?.__claudeClipboard);
    };
    const open = async ({ context = phone, url = panel.outerUrl, prepare } = {}) => {
        const ctx = await browser.newContext(context);
        if (prepare) await ctx.addInitScript(prepare);
        const page = await ctx.newPage();
        page.on('pageerror', error => errors.push(String(error)));
        await page.goto(url);
        await ready(page);
        return page;
    };
    const tap = (page, id) => page.panel.locator(id).tap({ force: true });
    const field = (page) => page.panel.locator('#compose-text');
    const box = (page, id) => page.panel.locator(id).evaluate(element => {
        const { top, bottom, left, right, height } = element.getBoundingClientRect();
        return { top, bottom, left, right, height };
    });
    const height = (page) => page.panel.evaluate(() => innerHeight);
    const sent = (page) => page.panel.evaluate(() => document.getElementById('terminal-frame').contentWindow.sent);
    // 'field', 'terminal' or null: who gets what is typed.
    const focus = (page) => page.panel.evaluate(() => {
        if (!document.hasFocus()) return null;
        if (document.activeElement.id === 'compose-text') return 'field';
        const win = document.getElementById('terminal-frame').contentWindow;
        return document.activeElement.id === 'terminal-frame' && win.document.activeElement === win.term.textarea ? 'terminal' : null;
    });
    const empty = (page) => page.panel.waitForFunction(() => document.getElementById('compose-text').value === '');

    // Closed at first; the pencil opens and closes it.
    let page = await open();
    const toggle = page.panel.locator('#compose-toggle');
    assert.equal(await field(page).isVisible(), false, engine);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    const before = await box(page, '#terminal-container');
    await tap(page, '#compose-toggle');
    assert.equal(await focus(page), 'field', `${engine}: the pencil puts the cursor into the field`);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.ok((await box(page, '#terminal-container')).height < before.height, `${engine}: the terminal makes room`);
    assert.equal((await box(page, '#key-bar')).bottom, await height(page), `${engine}: the key bar stays at the bottom`);
    await tap(page, '#compose-toggle');
    assert.equal(await field(page).isVisible(), false);
    assert.equal(await focus(page), 'terminal', `${engine}: closing hands the open keyboard to the terminal`);
    await tap(page, '#compose-toggle');
    await page.panel.evaluate(() => document.getElementById('terminal-frame').contentWindow.term.focus());
    await tap(page, '#compose-toggle');
    assert.equal(await focus(page), 'terminal', engine);
    // An open field nobody is in: the keyboard is closed and stays closed.
    await tap(page, '#compose-toggle');
    await field(page).evaluate(element => element.blur());
    await tap(page, '#compose-toggle');
    assert.equal(await focus(page), null, `${engine}: closing does not open the keyboard`);

    // The phone's keyboard is allowed to help, and iOS does not zoom in.
    const traits = await field(page).evaluate(element => [element.getAttribute('autocorrect'),
        element.getAttribute('autocapitalize'), element.spellcheck, parseFloat(getComputedStyle(element).fontSize)]);
    assert.deepEqual(traits, ['on', 'sentences', true, 16]);

    // Return makes a line, ⬆ sends all of it as one paste, then Enter.
    await tap(page, '#compose-toggle');
    await page.keyboard.type('eins');
    await page.keyboard.press('Enter');
    await page.keyboard.type('zwei');
    assert.deepEqual(await sent(page), [], `${engine}: nothing goes out while writing`);
    await tap(page, '#compose-send');
    await empty(page);
    assert.deepEqual(await sent(page), [['eins\nzwei', 'paste'], ['\r', true]], engine);
    assert.equal(await focus(page), 'field', `${engine}: the keyboard stays open for the next one`);
    // The same short answer twice, the second with a keyboard's Ctrl+Enter.
    await page.keyboard.type('ja');
    await tap(page, '#compose-send');
    await empty(page);
    await page.keyboard.type('ja');
    await page.keyboard.press('Control+Enter');
    await empty(page);
    assert.deepEqual((await sent(page)).slice(2), [['ja', 'paste'], ['\r', true], ['ja', 'paste'], ['\r', true]], engine);

    // The key bar still works on the terminal, for Claude's menus.
    await tap(page, '[data-key="up"]');
    assert.deepEqual((await sent(page)).at(-1), ['\x1b[A', true]);
    assert.equal(await focus(page), 'field', `${engine}: a key does not close the keyboard`);

    // A menu that swallows the text: no Enter, the text stays.
    await page.panel.evaluate(() => { document.getElementById('terminal-frame').contentWindow.echo = false; });
    await page.keyboard.type('Wie warm ist es');
    const count = (await sent(page)).length;
    await tap(page, '#compose-send');
    await page.waitForTimeout(100);
    await tap(page, '#compose-send');
    await page.panel.waitForFunction(() => document.getElementById('key-hint').textContent.startsWith('Not sent'));
    assert.deepEqual((await sent(page)).slice(count), [['Wie warm ist es', 'paste']], `${engine}: one try, no Enter`);
    assert.equal(await field(page).inputValue(), 'Wie warm ist es');
    const hint = await box(page, '#key-hint');
    assert.ok(hint.bottom <= (await box(page, '#compose')).top, `${engine}: the message covers neither field nor keys`);

    // The draft and the open field survive a reload; no keyboard jumps open.
    await page.reload();
    await ready(page);
    assert.equal(await field(page).isVisible(), true, engine);
    assert.equal(await field(page).inputValue(), 'Wie warm ist es', engine);
    assert.notEqual(await focus(page), 'field', engine);
    await tap(page, '#compose-send');
    await empty(page);
    await page.reload();
    await ready(page);
    assert.equal(await field(page).inputValue(), '', `${engine}: a sent text does not come back`);

    // It grows up to five lines and makes room for the keyboard.
    const small = (await box(page, '#compose-text')).height;
    await field(page).focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
    const grown = (await box(page, '#compose-text')).height;
    assert.ok(grown > small * 1.3, `${engine}: ${small} -> ${grown}`);
    for (let i = 0; i < 12; i++) await page.keyboard.press('Enter');
    const line = await field(page).evaluate(element => parseFloat(getComputedStyle(element).lineHeight));
    const full = (await box(page, '#compose-text')).height;
    assert.ok(full <= small + 4 * line + 1, `${engine}: at most five lines, got ${full}`);
    await page.evaluate(() => keyboard(400));
    await page.panel.waitForFunction(() => document.getElementById('container').classList.contains('above-keyboard'));
    const room = (await box(page, '#container')).height;
    await page.panel.waitForFunction(most => document.getElementById('compose-text').getBoundingClientRect().height <= most, room * 0.35 + 1);
    assert.ok(Math.abs((await box(page, '#key-bar')).bottom - room) < 1, `${engine}: the key bar ends at the keyboard`);
    // Claude shows nothing of its input below about seven rows, so the terminal
    // keeps twelve; what does not fit is cut off at the top.
    const terminal = () => page.panel.evaluate(() => {
        const frame = document.getElementById('terminal-frame');
        const around = document.getElementById('terminal-container').getBoundingClientRect();
        const { top, bottom } = frame.getBoundingClientRect();
        return { rows: frame.contentWindow.term.rows, hidden: around.top - top, below: bottom - around.bottom };
    });
    await page.evaluate(() => keyboard(320));
    await page.waitForTimeout(300);
    let shown = await terminal();
    assert.ok(shown.rows >= 12, `${engine}: ${shown.rows} rows with the keyboard open`);
    assert.ok(shown.hidden > 0 && Math.abs(shown.below) < 1, `${engine}: its last rows are the ones to see`);
    await page.panel.evaluate(() => { for (let i = 0; i < 6; i++) document.getElementById('text-size-larger').click(); });
    await page.waitForTimeout(100);
    shown = await terminal();
    assert.ok(shown.rows >= 12, `${engine}: ${shown.rows} rows with larger text`);
    await page.panel.evaluate(() => document.getElementById('text-size-value').click());
    await tap(page, '#compose-toggle');
    assert.deepEqual(await terminal().then(({ hidden, below }) => [hidden, below]), [0, 0], `${engine}: closed, as before`);
    await tap(page, '#compose-toggle');

    // On its side a phone has no room left for the panel's header.
    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => keyboard(240));
    await page.panel.waitForFunction(() => Math.abs(document.getElementById('container').getBoundingClientRect().height - 184) < 1);
    await page.waitForTimeout(100);
    assert.ok((await box(page, '#key-bar')).bottom <= 184.5, `${engine}: the key bar is above the keyboard`);
    assert.equal(await page.panel.locator('#header').isVisible(), false, engine);
    await page.setViewportSize(phone.viewport);
    await page.evaluate(() => keyboard(null));
    await page.panel.locator('#header').waitFor({ state: 'visible' });
    await field(page).fill('kurz');
    await tap(page, '#compose-send');
    await empty(page);
    assert.equal((await box(page, '#compose-text')).height, small, `${engine}: one line again after sending`);

    // The terminal's frame reloads (a reconnect) while a draft is there.
    await field(page).fill('danach');
    await page.panel.evaluate(() => {
        const win = document.getElementById('terminal-frame').contentWindow;
        delete win.term.__claudeClipboard;
        win.location.reload();
    });
    await page.waitForTimeout(100);
    await ready(page);
    await tap(page, '#compose-send');
    await empty(page);
    assert.deepEqual(await sent(page), [['danach', 'paste'], ['\r', true]], `${engine}: goes to the new terminal`);

    // iOS scrolls Home Assistant's page when the field gets the focus. Back in
    // its place, the panel ends at the keyboard again.
    await field(page).evaluate(element => element.blur());
    await page.waitForTimeout(400);
    await page.evaluate(() => { document.documentElement.style.overflow = 'visible'; document.body.style.height = '3000px'; });
    await page.panel.evaluate(() => {
        document.getElementById('compose-text').addEventListener('focus', () => {
            parent.scrollTo(0, 80);
            parent.keyboard(508);
        }, { once: true });
    });
    await field(page).tap();
    await page.waitForFunction(() => scrollY === 80);
    await page.waitForFunction(() => scrollY === 0, null, { timeout: 2000 });
    await page.waitForTimeout(100);
    assert.ok(Math.abs((await box(page, '#key-bar')).bottom + 56 - 508) < 1, `${engine}: the key bar is not behind the keyboard`);
    // Where someone scrolls to on purpose, the page stays.
    await page.evaluate(() => { keyboard(null); scrollTo(0, 300); });
    await field(page).evaluate(element => element.blur());
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => scrollY), 300, `${engine}: leaving the field does not jump back`);
    await page.evaluate(() => scrollTo(0, 500));
    await field(page).evaluate(element => element.focus({ preventScroll: true }));
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => scrollY), 500, `${engine}: neither does a focus without a tap`);
    await page.context().close();

    // Another origin around it, and no storage at all.
    page = await open({ url: panel.foreignUrl, prepare: () => {
        for (const name of ['localStorage', 'sessionStorage']) {
            Object.defineProperty(window, name, { get() { throw new Error('denied'); } });
        }
    } });
    await tap(page, '#compose-toggle');
    await page.keyboard.type('geht');
    await tap(page, '#compose-send');
    await empty(page);
    await page.context().close();

    // The smallest phone with wide letters: seven keys, nothing cut off.
    page = await open({ context: { ...phone, viewport: { width: 320, height: 568 } } });
    await page.panel.addStyleTag({ content: "* { font-family: Verdana, 'DejaVu Sans' !important; }" });
    await tap(page, '[data-key="ctrl-c"]');
    const keys = await page.panel.evaluate(() => [...document.querySelectorAll('#key-bar button')].map(button => {
        const range = document.createRange();
        range.selectNodeContents(button);
        const text = range.getBoundingClientRect();
        const { left, right } = button.getBoundingClientRect();
        return { text: button.textContent, fits: left >= 0 && right <= innerWidth && text.left >= left && text.right <= right };
    }));
    assert.equal(keys.length, 7);
    assert.ok(keys.some(key => key.text === 'wait'), engine);
    assert.deepEqual(keys.filter(key => !key.fits), [], `${engine}: every key fits at 320 px`);
    await page.context().close();

    // A computer without a touchscreen: neither bar nor field.
    page = await open({ context: { viewport: { width: 1280, height: 800 } },
        prepare: () => localStorage.setItem('claude-workbench.compose-open', '1') });
    assert.equal(await field(page).isVisible(), false, engine);
    assert.equal(await page.panel.locator('#key-bar').isVisible(), false, engine);
    await page.context().close();

    // WebKit reports a refused look at another origin even when it is caught.
    assert.deepEqual(errors.filter(error => !error.startsWith('Blocked a frame')), [], engine);
    console.log(`PASS ${engine}: text field, sending, draft, room for the keyboard`);
});
await panel.close();
