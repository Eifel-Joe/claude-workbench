// The real panel in an iframe, as in Home Assistant, while the outer window
// reports an on-screen keyboard the way iOS does (p02): prompt and key bar end
// at the keyboard. What iOS really reports, only a real iPhone shows.
import assert from 'node:assert/strict';
import playwright from 'playwright';
import { startPanel, withEngines } from './panel-server.mjs';

const panel = await startPanel();
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

await withEngines(playwright, async (browser, engine) => {
    const context = await browser.newContext(phone);
    const open = async (url) => {
        const page = await context.newPage();
        page.errors = [];
        page.on('pageerror', error => page.errors.push(String(error)));
        await page.goto(url);
        page.panel = await ready(page);
        return page;
    };
    // The panel's frame, once its terminal is up.
    async function ready(page) {
        const frame = await (await page.waitForSelector('#panel')).contentFrame();
        await frame.waitForFunction(() => document.getElementById('terminal-frame').contentWindow?.term?.__claudeClipboard);
        return frame;
    }
    // Where the key bar ends in the outer window, and the terminal's fits.
    const look = (page, top = 56) => page.panel.evaluate(top => {
        const bar = document.getElementById('key-bar');
        const term = document.getElementById('terminal-frame').contentWindow.term;
        return {
            bottom: Math.round(bar.getBoundingClientRect().bottom + top),
            padding: getComputedStyle(bar).paddingBottom,
            aboveKeyboard: document.getElementById('container').classList.contains('above-keyboard'),
            rows: term.rows, fits: term.fits
        };
    }, top);
    const keyboard = async (page, height, more) => {
        await page.evaluate(([height, more]) => window.keyboard(height, more), [height, more]);
        await page.waitForTimeout(250); // one frame, then the terminal settles after 150 ms
    };

    const page = await open(panel.outerUrl);
    // Stands in for an iPhone's home bar: no browser under test has one.
    await page.panel.addStyleTag({ content: '#key-bar { padding-bottom: 34px }' });
    await page.waitForTimeout(250); // the terminal follows its smaller frame
    const before = await look(page);
    assert.equal(before.bottom, 844, `${engine}: without a keyboard the panel fills its frame`);
    assert.equal(before.padding, '34px');

    await keyboard(page, 508);
    const open508 = await look(page);
    assert.equal(open508.bottom, 508, `${engine}: the key bar ends at the keyboard`);
    assert.ok(open508.rows < before.rows && open508.fits > before.fits, `${engine}: the terminal was fitted`);
    assert.equal(open508.aboveKeyboard, true);
    assert.equal(open508.padding, '4px', `${engine}: no room for the home bar above the keyboard`);

    await keyboard(page, 508, { offsetTop: 120 });
    assert.equal((await look(page)).bottom, 628, `${engine}: iOS moved the visible part down`);

    await keyboard(page, null);
    const after = await look(page);
    assert.deepEqual([after.bottom, after.rows, after.padding, after.aboveKeyboard],
        [844, before.rows, '34px', false], `${engine}: back to the full height`);

    await keyboard(page, 422, { scale: 2, offsetTop: 100 });
    const zoomed = await look(page);
    assert.deepEqual([zoomed.bottom, zoomed.fits], [844, after.fits], `${engine}: zooming leaves the terminal alone`);

    // Moved down completely, the panel is as high as without a keyboard. Closed
    // from there, the height stays the same, but the home bar is back.
    await keyboard(page, 508, { offsetTop: 336 });
    const down = await look(page);
    assert.deepEqual([down.bottom, down.padding], [844, '4px'], `${engine}: moved down completely`);
    await keyboard(page, null);
    const closed = await look(page);
    assert.deepEqual([closed.bottom, closed.padding], [844, '34px'], `${engine}: closed from there`);

    // Turned with the keyboard open: 114 px would be left, too few to use.
    await keyboard(page, 508);
    await page.setViewportSize({ width: 844, height: 390 });
    await keyboard(page, 170);
    assert.equal((await look(page)).bottom, 390, `${engine}: landscape fills the frame`);
    await page.setViewportSize({ width: 390, height: 844 });
    await keyboard(page, 508);
    assert.equal((await look(page)).bottom, 508, `${engine}: and back`);

    // Leaving the panel drops the iframe; the outer window lives on.
    for (let visit = 0; visit < 3; visit++) {
        await page.evaluate(() => { document.getElementById('panel').remove(); addPanel(); });
        page.panel = await ready(page);
        assert.deepEqual(await page.evaluate(() => outerListeners.map(([type]) => type).sort()), ['resize', 'scroll'],
            `${engine}: visit ${visit} leaves listeners behind`);
    }
    assert.equal((await look(page)).bottom, 508, `${engine}: opened while the keyboard is there`);
    assert.deepEqual(page.errors, []);

    const dashboard = await open(`${panel.outerUrl}?top=300`);
    assert.equal((await look(dashboard, 300)).bottom, 844, `${engine}: further down a page nothing is cut`);
    await keyboard(dashboard, 508);
    assert.equal((await look(dashboard, 300)).bottom, 508);
    assert.deepEqual(dashboard.errors, []);

    const foreign = await open(panel.foreignUrl);
    assert.equal((await look(foreign)).bottom, 844, `${engine}: another origin outside: as on its own`);
    // WebKit also logs the refused look outside; nothing was thrown.
    assert.deepEqual(foreign.errors.filter(error => !error.startsWith('Blocked a frame')), []);

    console.log(`PASS ${engine}: the panel ends at the on-screen keyboard`);
});
await panel.close();
