// The Aa button in the real panel (n58): the size reaches the terminal and
// survives a reload, the popover stays on the screen, and tapping it neither
// closes nor opens the phone's keyboard.
import assert from 'node:assert/strict';
import playwright from 'playwright';
import { startPanel, withEngines } from './panel-server.mjs';

const panel = await startPanel();
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

await withEngines(playwright, async (browser, engine) => {
    // One browser profile per case, so no saved size gets into the next.
    const open = async (url = panel.url, prepare) => {
        const context = await browser.newContext(phone);
        if (prepare) await context.addInitScript(prepare);
        const page = await context.newPage();
        page.errors = [];
        page.on('pageerror', error => page.errors.push(String(error)));
        await page.goto(url);
        page.panel = url === panel.url ? page.mainFrame() : await (await page.waitForSelector('#panel')).contentFrame();
        await ready(page);
        return page;
    };
    const ready = (page) => page.panel.waitForFunction(() =>
        document.getElementById('terminal-frame').contentWindow?.term?.__claudeClipboard);
    // A finger also taps what aria-disabled marks; Playwright needs force for it.
    const tap = (page, id) => page.panel.locator(id).tap({ force: true });
    const popoverShown = (page) => page.panel.locator('#text-size-popover').isVisible();
    const terminal = (page) => page.panel.evaluate(() => {
        const win = document.getElementById('terminal-frame').contentWindow;
        return { size: win.term.options.fontSize, cols: win.term.cols,
            focused: win.document.hasFocus() && win.document.activeElement === win.term.textarea };
    });
    const focusTerminal = (page) => page.panel.evaluate(() => document.getElementById('terminal-frame').contentWindow.term.focus());

    const page = await open();
    const before = await terminal(page);
    assert.deepEqual([before.size, before.focused], [13, false]);

    // Keyboard closed: it stays closed.
    await tap(page, '#text-size-btn');
    assert.equal(await popoverShown(page), true);
    await tap(page, '#text-size-larger');
    const larger = await terminal(page);
    assert.equal(larger.size, 14, `${engine}: A+`);
    assert.ok(larger.cols < before.cols, `${engine}: the terminal was refitted`);
    assert.equal(larger.focused, false, `${engine}: the tap must not open the keyboard`);
    assert.equal(await page.panel.locator('#text-size-value').textContent(), '14');

    // Keyboard open: it stays open, also on a button that does nothing any more.
    await focusTerminal(page);
    for (let i = 0; i < 7; i++) await tap(page, '#text-size-smaller');
    const smallest = await terminal(page);
    assert.deepEqual([smallest.size, smallest.focused], [8, true], `${engine}: stops at 8, keyboard stays open`);
    assert.equal(await page.panel.locator('#text-size-smaller').getAttribute('aria-disabled'), 'true');
    await tap(page, '#text-size-larger');
    assert.equal(await page.panel.locator('#text-size-smaller').getAttribute('aria-disabled'), 'false');

    // A reconnect reloads the terminal's frame, also while the popover is open.
    await page.panel.evaluate(() => {
        const win = document.getElementById('terminal-frame').contentWindow;
        delete win.term.__claudeClipboard;
        win.location.reload();
    });
    await page.waitForTimeout(100);
    await ready(page);
    assert.equal((await terminal(page)).size, 9, `${engine}: after the terminal reloaded`);
    await page.reload();
    await ready(page);
    assert.equal((await terminal(page)).size, 9, `${engine}: after the page reloaded`);
    await tap(page, '#text-size-btn');
    await tap(page, '#text-size-value');
    assert.equal((await terminal(page)).size, 13, `${engine}: tapping the size resets it`);
    assert.equal(await page.evaluate(() => localStorage.length), 0, `${engine}: nothing left in the storage`);

    // Ways to close it.
    await tap(page, '#text-size-btn');
    assert.equal(await popoverShown(page), false, `${engine}: Aa closes`);
    await tap(page, '#text-size-btn');
    await page.locator('#header').tap({ position: { x: 3, y: 3 } });
    assert.equal(await popoverShown(page), false, `${engine}: a tap elsewhere closes`);
    await tap(page, '#text-size-btn');
    await page.locator('#text-size-btn').focus();
    await page.keyboard.press('Escape');
    assert.equal(await popoverShown(page), false, `${engine}: Escape closes`);
    assert.equal(await page.locator('#text-size-btn').getAttribute('aria-expanded'), 'false');
    await tap(page, '#text-size-btn');
    await page.waitForTimeout(2000);
    await tap(page, '#text-size-larger');
    await page.waitForTimeout(2000);
    assert.equal(await popoverShown(page), true, `${engine}: every use starts the 3 s again`);
    await page.waitForTimeout(1500);
    assert.equal(await popoverShown(page), false, `${engine}: closes by itself`);

    // On the screen at every width, also with the "Copy link" button.
    for (const width of [320, 360, 390, 701, 1280]) {
        for (const withLink of [false, true]) {
            await page.setViewportSize({ width, height: 700 });
            await page.evaluate(on => { document.getElementById('link-btn').style.display = on ? 'inline-flex' : 'none'; }, withLink);
            await tap(page, '#text-size-btn');
            const box = await page.locator('#text-size-popover').boundingBox();
            assert.ok(box.x >= 0 && box.x + box.width <= width, `${engine} ${width}px, link ${withLink}: popover at ${JSON.stringify(box)}`);
            await tap(page, '#text-size-btn');
        }
    }
    assert.deepEqual(page.errors, []);

    // In Home Assistant with the keyboard open (p02): the key bar stays put.
    const framed = await open(panel.outerUrl);
    await focusTerminal(framed);
    await framed.evaluate(() => keyboard(508));
    await framed.waitForTimeout(250);
    const barBottom = () => framed.panel.evaluate(() => Math.round(document.getElementById('key-bar').getBoundingClientRect().bottom + 56));
    assert.equal(await barBottom(), 508);
    await tap(framed, '#text-size-btn');
    await tap(framed, '#text-size-larger');
    await framed.waitForTimeout(250);
    assert.equal(await barBottom(), 508, `${engine}: the key bar moved`);
    const withKeyboard = await terminal(framed);
    assert.deepEqual([withKeyboard.size, withKeyboard.focused], [14, true], `${engine}: with the keyboard open`);
    assert.deepEqual(framed.errors, []);

    // A browser that refuses storage.
    const locked = await open(panel.url, () => {
        Object.defineProperty(window, 'localStorage', { get() { throw new Error('SecurityError'); } });
    });
    await tap(locked, '#text-size-btn');
    await tap(locked, '#text-size-larger');
    assert.equal((await terminal(locked)).size, 14, `${engine}: without storage`);
    assert.deepEqual(locked.errors, []);

    console.log(`PASS ${engine}: terminal text size`);
});
await panel.close();
