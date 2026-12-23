## Type like in any app on your phone, hold ^C to quit

- **A text field for phones.** The new key **✎** on the key bar opens a field in which your phone's keyboard works as in other apps: autocorrection, capital letters, suggestions, dictation, a full stop from two spaces. Return makes a new line, **⬆** sends. Typing directly into the terminal works as before, and nothing changes on a computer without a touchscreen.
- **Sending cannot confirm a menu by accident.** Enter is pressed only once the terminal shows your text. If a menu opened meanwhile or the connection is gone, the text stays in the field and the panel says so. Unsent text survives a reload and leaving the panel.
- **Hold ^C for a second to quit Claude.** The session picker opens. While Claude works or a menu is open, holding only cancels that; hold again to quit. A double tap still does not quit, but now says how to.

**Check after the update:** the header says "Claude Workbench 3.6.9". On a phone, the key bar starts with ✎; tap it, write something and send it with ⬆.

For shell commands, type into the terminal: an iPhone turns `--` into a dash in the text field.

The text field and holding ^C are our own. Thanks to Neil Sleightholm (nsleigh, ESJavadex/claude-code-ha#88, ESJavadex/claude-code-ha@4bfd6c77) for putting Home Assistant's page back after iOS scrolled it and for Ctrl+Enter, to owine (owine/claude-terminal-home-assistant#589) for sending text as one cleaned paste, and to mattbsea (mattbsea/home-assistant-addons@ed215953), weiting-tw (weiting-tw/home-assistant-addons@fe0a4ec9) and marcjay (marcjay/claude-code-ha@f6674b77) for the key bar. Full details: [CHANGELOG](https://github.com/Eifel-Joe/claude-workbench/blob/main/claude-workbench/CHANGELOG.md).
