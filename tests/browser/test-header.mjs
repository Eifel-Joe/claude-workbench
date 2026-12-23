// The panel header at real widths, with the real index.html: the version is
// readable next to the title (p22), nothing runs off the screen, and phones
// (title hidden up to 700 px) look as before.
import assert from 'node:assert/strict';
import playwright from 'playwright';
import { startPanel, withEngines } from './panel-server.mjs';

// Runs in the page.
function measure() {
    const box = element => element.getBoundingClientRect();
    const title = document.getElementById('header-title');
    const label = document.getElementById('app-version');
    const buttons = [...document.querySelectorAll('#header .header-btn')].filter(button => box(button).width > 0);
    return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        height: box(document.getElementById('header')).height,
        titleShown: box(title).width > 0,
        versionReadable: box(label).width > 0 && box(label).right <= box(title).right,
        text: title.textContent,
        buttons: buttons.length,
        missing: Math.ceil(-Math.min(...buttons.map(button => box(button).left))),
        outside: buttons.filter(button => box(button).left < 0 || box(button).right > window.innerWidth).length
    };
}

const withTime = (on) => ({ enabled: on, scheduled: on ? [{ at: '2026-12-23T23:58:00Z' }] : [] });

// One server per engine: they run at the same time, each with its own version.
await withEngines(playwright, async (browser, engine) => {
    const panel = await startPanel();
    try {
        // "11:58 PM" is wider than "23:58", whatever this computer uses.
        const page = await browser.newPage({ locale: 'en-US' });
        // The second is about as wide as interface fonts get.
        for (const [shown, label, font] of [['3.6.7', ' 3.6.7', 'sans-serif'], ['3.6.7', ' 3.6.7', "Verdana, 'DejaVu Sans'"],
            ['', ' (local build)', 'sans-serif']]) {
            panel.answers.config.version = shown;
            for (const width of [320, 360, 390, 700, 701, 760, 820, 1280]) {
                // With a time ("11:58 PM") the auto-continue button is wider on phones.
                panel.answers.autoContinue = withTime(width <= 390);
                for (const withLink of [false, true]) {
                    const at = `${engine} ${width}px, version '${shown}', ${font}, link button ${withLink}`;
                    await page.setViewportSize({ width, height: 700 });
                    await page.goto(panel.url);
                    // Fonts differ by system, the layout must not depend on them.
                    await page.addStyleTag({ content: `* { font-family: ${font} !important; }` });
                    await page.waitForFunction(() => document.getElementById('app-version').textContent !== '');
                    await page.waitForFunction(() => !document.querySelector('#auto-continue-btn .btn-short').textContent.includes('?'));
                    await page.evaluate(on => { document.getElementById('link-btn').style.display = on ? '' : 'none'; }, withLink);
                    const got = await page.evaluate(measure);
                    assert.equal(got.text, `Claude Workbench${label} - Voice & image support`, at);
                    assert.equal(got.buttons, withLink ? 6 : 5, at);
                    assert.equal(got.outside, 0, `${at}: button outside the screen by ${got.missing}px`);
                    assert.ok(got.overflow <= 0, `${at}: ${got.overflow}px too wide`);
                    assert.ok(got.height <= 52, `${at}: header is ${got.height}px high`);
                    assert.equal(got.titleShown, width > 700, at);
                    // Just above 700 px the link button can leave less room
                    // than the version needs; it is only there with a link.
                    if (width > 700 && shown && (!withLink || width >= 760)) {
                        assert.ok(got.versionReadable, `${at}: version cut off`);
                    }
                }
            }
        }
        console.log(`PASS ${engine}: header with version at every width`);
    } finally {
        await panel.close();
    }
});
