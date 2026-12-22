## Login link as a notification, smaller backups

- **Claude's login link as a notification.** While Claude waits for a login, the link appears behind the bell in Home Assistant, also in the Companion app (no push message). Open it, sign in and paste the code into the terminal. The notification goes away once you are logged in or cancel. Every signed-in Home Assistant user sees it; the link gives no access to your Claude account, and the new option `login_notification` turns it off.
- **"Copy link" copies the whole login link again.** At some window widths, for example on a phone, the button cut off the shorter link of newer Claude versions without saying so.
- **Smaller backups.** The Claude Code kept in `/data/npm` (about 240 MB), old versions and caches are no longer part of the app's backups. Logins, history, settings, plugins, packages and images stay in. After a restore the app downloads Claude Code again; without a network the version from the app image runs. Other npm programs you put into `/data/npm` yourself are left out too.
- **The panel header shows the installed version.** On phones the title stays hidden.

**Check after the update:** the header says "Claude Workbench 3.6.7". `/login` in Claude brings up the notification "Claude Code login", and pressing Esc removes it after about 15 seconds. The backup made right before the update still has the old size; the next one is smaller.

Thanks to heman22union (heytcass/home-assistant-addons#124, #123), Tom Cassady (heytcass, heytcass/home-assistant-addons#130, @27fa5f7e, @b913b30d), Neil Sleightholm (nsleigh, ESJavadex/claude-code-ha@6bf26105, #86, @257938e3, @c5cdfb47), ESJavadex (ESJavadex/claude-code-ha#49, @bf566805), owine (owine/claude-terminal-home-assistant#416, #593, #614) and mattbsea (commit d9cbf643). Full details: [CHANGELOG](https://github.com/Eifel-Joe/claude-workbench/blob/main/claude-workbench/CHANGELOG.md).
