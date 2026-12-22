## Security: only Home Assistant can open the terminal

This release closes four gaps. An update is recommended for every installation.

- **Other apps could open the terminal.** Any app on Home Assistant's internal network could connect directly, without a login, and got a root shell. The panel and the terminal now answer only Home Assistant's ingress; everyone else gets 403, and the log names the address. A reverse proxy running as an app that forwards straight to port 7680 is refused too: let it forward to Home Assistant and open the panel there.
- **Copied text could hide a command.** A program in the terminal could put control characters on the clipboard that make the next paste run a command by itself. They are now removed before every copy, and tmux no longer answers clipboard read requests, for example from a remote machine over SSH. `/copy` works as before.
- **A file in `/config` could run with the app's rights** when the Python environment was built. The app now starts outside your configuration folder; the terminal still opens in `/config`.
- **The proxy library** is updated to a version without a published crash bug (GHSA-hvp5-3mrg-q5hg).

Also fixed: with `use_persistent_claude` switched off, `claude` typed in the terminal could start an outdated version left by an earlier `claude update`. The app now replaces that link; the old program file stays, and the log names it.

**Check after the update:** the panel opens from the sidebar and the terminal connects. `pwd` in the shell says `/config`, and Claude's `/copy` fills the clipboard. The log has no line `Refused a connection from 172.30.32.2`; a line with another address names an app or the host that tried to connect directly.

Thanks to owine (owine/claude-terminal-home-assistant#530, #531, #533, #542), heytcass (heytcass/home-assistant-addons@1addeb33) and WheapLabs, who reported it there (#146), Neil Sleightholm (nsleigh, ESJavadex/claude-code-ha@d0ffb2c0) and ESJavadex (ESJavadex/claude-code-ha@32fdd07d). Full details: [CHANGELOG](https://github.com/Eifel-Joe/claude-workbench/blob/main/claude-workbench/CHANGELOG.md).
