## Better on phones: keyboard, text size, session picker

- **The iPhone keyboard no longer covers prompt and key bar.** In Home Assistant they slid behind the on-screen keyboard until you typed something. The panel now ends right above it. Zooming in with two fingers does not resize the terminal.
- **Text size of the terminal.** The new button **Aa** in the header opens A− / size / A+, from 8 to 32 pixels; tapping the size goes back to 13. Every browser keeps its own size.
- **The session picker fits a phone.** Narrow screens get a short form without the frame. It is drawn again when you turn the phone, and what you have typed so far stays. The numbers are the same.
- **The session picker works after Claude crashed.** The menu took no number and no Enter when Claude had ended without tidying up. It now resets the terminal first.
- **The login helper no longer offers two ways that cannot work.** A login code only works in the Claude that showed its link; typed into the helper or read from `/config/auth-code.txt` it ended up as a message in a new conversation. The helper now shows how to open the link and paste the code. Its numbers changed: 1 starts Claude, 2 goes back. If `/config/auth-code.txt` still exists, you can delete it.

**Check after the update:** the header says "Claude Workbench 3.6.8" and has the button Aa. On an iPhone, tap into the terminal: the key bar sits right above the keyboard.

Thanks to Neil Sleightholm (nsleigh, ESJavadex/claude-code-ha#50, ESJavadex/claude-code-ha@b9c5b420, ESJavadex/claude-code-ha#85, ESJavadex/claude-code-ha@4a86152d, and the single-button idea in ESJavadex/claude-code-ha#102), Thomas Maimann Andersen (Acoon, ESJavadex/claude-code-ha#102, ESJavadex/claude-code-ha@a8284cbc, ESJavadex/claude-code-ha@b6ab4363), owine (owine/claude-terminal-home-assistant#434, owine/claude-terminal-home-assistant#662, owine/claude-terminal-home-assistant#703, owine/claude-terminal-home-assistant#707), ESJavadex (ESJavadex/claude-code-ha@ef8f83cb) and PeterLinuxOSS (ESJavadex/claude-code-ha@2c3c0551). Full details: [CHANGELOG](https://github.com/Eifel-Joe/claude-workbench/blob/main/claude-workbench/CHANGELOG.md).
