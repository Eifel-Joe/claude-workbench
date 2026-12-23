# Sitzungsstand

## 2026-12-23 (28) — 3.6.9 Textfeld am Handy, ^C halten (n80, n81)

### Stand
- Spec `docs/specs/2026-12-23-round-3.6.9-design.md` (mit den Messungen am echten Claude), Plan
  `docs/plans/2026-12-23-round-3.6.9.md`, Branch `feat/round-3.6.9` von `main` (`d7df1f09`). Spec und Plan freigegeben.
- n80 `installKeyBar` in `workbench-ui.js` (`sendTwice`, `lockKey`). n81 `public/compose-field.js`, verdrahtet in
  `installComposeField` in `index.html`. Hinweiszeile `#key-hint`.
- `ci-real-terminal.mjs` bedient jetzt auch das echte Claude Code im Image, `fake-claude-api.mjs` antwortet ihm.
- Lokal grün: alle geänderten Einzelsuiten, alle Browser-Tests in Chromium und WebKit.
  unbestätigt bis CI: `ci-real-terminal.mjs`, `run-tests.sh` vollständig.
- Opus-Review: ein Critical (Text im niedrigen Terminal nicht erkannt, zweiter Versuch doppelt), zwei Important (grauer
  Vorschlag, Panelhöhe nach dem Zurückschieben), vier Minor; alle behoben, am echten Claude mit 7 bis 12 Zeilen nachgemessen.
- unbestätigt bis zum echten iPhone: Autokorrektur, Diktieren und Doppel-Leerzeichen im Feld, ob iOS die Seite
  verschiebt und sie zurückkommt, ob Halten weder Menü noch Lupe zeigt.

### Verworfen
- Autokorrektur am Eingabefeld von xterm.js: Text käme doppelt (xtermjs/xterm.js#6060, xtermjs/xterm.js#6078).
- ^C senden, bis Claude weg ist: Ein drittes trifft die Sitzungsauswahl und beendet sie.
- Enter gleich nach dem Einfügen: Im `/model`-Menü verschwindet der Text und Enter wählt ein Modell.

### Fallen
- Claude Code lässt sich ohne Konto im Pseudo-Terminal messen: `CLAUDE_CONFIG_DIR` mit vorbereiteter `.claude.json`,
  Wegwerf-Schlüssel und `ANTHROPIC_BASE_URL` auf einen eigenen Server (`tests/browser/fake-claude-api.mjs`).
- Unter etwa sieben Zeilen zeigt Claude seine Eingabe gar nicht. Deshalb hält das offene Feld das Terminal auf zwölf Zeilen.
- `test-image-service.js` nicht neben fünf Browser-Suiten starten: Der Dienst braucht dann zu lange zum Hochfahren.
- ⬆ und ✎ zeichnet iOS ohne U+FE0E als buntes Emoji.

### Nächste Schritte
- PR, CI grün; danach Hauptsitzung: Merge, Release (`docs/release-notes-3.6.9.md`), HA-Update, Prüfung am
  echten iPhone.

### Empfohlene Skills
- `task-loop`, `release-weg`.

## 2026-12-23 (27) — 3.6.8 Handy-Bedienung und Anmeldehilfe (n55, p02, n57, n58)

### Stand
- Spec `docs/specs/2026-12-23-round-3.6.8-design.md`, Plan `docs/plans/2026-12-23-round-3.6.8.md`,
  Branch `feat/round-3.6.8` von `main` (`8de38574`). Spec und Plan freigegeben.
- n55 `claude-auth-helper.sh` nur noch Tipps und `claude`. n57 schmale Fassung, `get_user_choice` liest
  zeichenweise; `reset_terminal` vor jedem Menü (Absturz von Claude, Nachtrag). p02 `public/viewport-fit.js`. n58 `public/terminal-text-size.js`, Knopf `#text-size`.
- Browser-Tests teilen sich `tests/browser/panel-server.mjs` (echte Seite, nachgestelltes Terminal und äußeres
  Fenster). `ci-real-terminal.mjs` prüft das Panel in der CI mit echtem ttyd und tmux.
- Lokal grün: alle geänderten Einzelsuiten, Browser-Tests in Chromium und WebKit.
  unbestätigt bis CI: Boot-Test, `ci-real-terminal.mjs`, `test-production-run.sh` (jq fehlt lokal).
- Opus-Review: kein Critical; zwei Important behoben (Abstand der Tastenleiste blieb nach ganz nach unten
  geschobenem Ausschnitt stehen; `ci-real-terminal.mjs` verglich Spalten zweier xterm-Renderer), vier Minor behoben.
- unbestätigt: was iOS am echten iPhone meldet, und der Abstand zur Home-Leiste bei offener Tastatur.

### Verworfen
- Kürzen auch beim Zoomen (Vorlagen): Das Terminal bräche beim Vergrößern um. Maß ist `height × scale`.
- Fokus nach dem Größenfeld zurückgeben (Vorlagen): öffnet am Handy die Tastatur. Der Fokus geht gar nicht weg.
- Zeilenweises Lesen in der Sitzungsauswahl: Getipptes wäre nach dem Neuzeichnen unsichtbar.

### Fallen
- Nach `if befehl; then …; fi` ohne `else` ist `$?` 0. Den Status von `read -t` vorher merken.
- Ein `disabled`-Knopf bekommt kein `mousedown`, ein Tippen darauf nimmt dem Terminal den Fokus. Deshalb
  `aria-disabled`; Playwright braucht dafür `force`.
- Mit „Copy link“ ist der Kopf knapp über 700 px am vollsten, nicht am Handy.

### Nächste Schritte
- PR, CI grün; danach Hauptsitzung: Merge, Release (`docs/release-notes-3.6.8.md`), HA-Update, Prüfung
  nach „Check after the update“ am echten iPhone.

### Empfohlene Skills
- `task-loop`, `release-weg`.

## 2026-12-22 (26) — 3.6.7 Version im Kopf, Login-Benachrichtigung, kleinere Backups (p22, p23, p09)

### Stand
- Spec `docs/specs/2026-12-22-round-3.6.7-design.md`, Plan `docs/plans/2026-12-22-round-3.6.7.md`,
  Branch `feat/round-3.6.7` von `main` (`039af133`). Spec und Plan freigegeben.
- p22 `BUILD_VERSION` → `/etc/claude-workbench-version` → `/config`. p23 `image-service/login-notifier.js`,
  Erkennung `loginLinkOnScreen`/`isLoginLink` in `terminal-clipboard.js`, Option `login_notification`.
  p09 `backup_exclude`, `setup_persistent_claude` installiert ein fehlendes `/data/npm`.
- Lokal grün: alle geänderten Einzelsuiten, Kopf und Tastenleiste in Chromium und WebKit.
  unbestätigt bis CI: `test-production-run.sh`, `test-package-names.sh` (jq fehlt lokal), Boot-Test.
- unbestätigt: Ersparnis im fertigen Backup (auf HA-Test messen).

### Verworfen
- Watcher als Bash-Skript wie bei den Upstreams: zweite Link-Erkennung neben der im Browser.
- Ablaufzeit aus der Anmeldedatei lesen: `stat` genügt, der Inhalt bleibt zu.

### Fallen
- „Copy link“ schnitt den kurzen Login-Link ab: Ein Rest, der mit einem Buchstaben beginnt, galt als
  nächstes Wort. Für Login-Links gilt in `joinRows` jetzt eine eigene Regel.
- `home/.claude/plugins/cache` ist kein Cache, sondern der Ablageort der Plugins. Nie ausschließen.
- Python-Hilfsskripte mit `EOF` im Text nie über einen Heredoc mit derselben Marke starten: Der Rest läuft
  als Shell-Befehl.

### Nächste Schritte
- PR, CI grün; danach Hauptsitzung: Merge, Release (`docs/release-notes-3.6.7.md`), HA-Update, Prüfung
  nach „Check after the update“.

### Empfohlene Skills
- `task-loop`, `release-weg`.

## 2026-12-22 (25) — 3.6.6 Sicherheitsrunde (n50, p24, n52, n53, p25)

### Stand
- Spec `docs/specs/2026-12-22-round-3.6.6-design.md`, Plan `docs/plans/2026-12-22-round-3.6.6.md`,
  Branch `fix/round-3.6.6` von `main` (`413edba0`). Spec und Plan freigegeben.
- n50 `http-proxy-middleware` 4.2.2, Audit rc=0. p24 `image-service/ingress-guard.js`, `ws: false`.
  n52 `sanitizeForClipboard`, `get-clipboard off`. n53 `cd /` in `main`, `python -I`, `-c /config`.
  p25 `relink_stale_native_claude`.
- Opus-Review: kein Critical/Important. Ein Minor als Important behoben (`timeout -k 5`, auch in
  `setup_persistent_claude` und `health-check.sh`), vier Textfunde übernommen.
- Lokal grün: alle geänderten Einzelsuiten. unbestätigt bis CI: `test-production-run.sh`,
  `test-package-names.sh` (jq fehlt lokal), Boot-Test am echten Image.
- unbestätigt: Ingress-Adresse `172.30.32.2` an einer laufenden Installation (belegt in
  Supervisor-Quelltext und Entwicklerdoku).

### Verworfen
- Sperre als App-Option oder „offen ohne Supervisor“: ließe sich versehentlich öffnen.
- Alte Claude-Datei löschen: Ein Zeitlimit kann ein funktionierendes Claude als kaputt einstufen.

### Fallen
- `ws: true` in http-proxy-middleware hängt einen zweiten `upgrade`-Listener an, der jede eigene Prüfung
  umgeht (Gegenprobe in `tests/test-image-service.js`).
- Git Bash kopiert bei `ln -s`; mit `MSYS=winsymlinks:sys` entstehen echte Links, auch ohne Adminrechte.
- `PATH` mit `system32` vorn ist nur für die Node-Suiten nötig; Bash-Suiten nehmen dann das falsche `sort`.

### Nächste Schritte
- PR, CI grün; danach Hauptsitzung: Merge, Release (`docs/release-notes-3.6.6.md`), HA-Update, Prüfung
  nach „Check after the update“, dazu Zugriff aus einer anderen App (403).

### Empfohlene Skills
- `task-loop`, `release-weg`.

## 2026-11-07 (24) — 3.6.5 Übernahme aus einer später installierten alten App (n40)

### Stand
- Spec `docs/specs/2026-11-06-round-3.6.5-design.md`, Plan `docs/plans/2026-11-06-round-3.6.5.md`,
  Branch `fix/round-3.6.5` von `main` (`e62e4d8f`). Variante B vom User gewählt, Spec/Plan freigegeben.
- `apply.js` `setAsideOwnSetup`: ohne eigene Claude-Daten ersetzen die alten `~/.claude.json` (nur wenn
  vorhanden) und die Gruppe `settings.json` + beide Plugin-Listen (+ unsere Plugin-Merkdatei) unsere als
  ganze Dateien; erst kopieren (`*.takeover`), dann tauschen; unsere nach
  `/data/migration/replaced/<datum>/`. `paths.js` `replaced`.
- Opus-Review: kein Critical/Important; Minor 1 (zweite Übernahme am selben Tag überschreibt
  `replaced/<datum>`) als Important behoben (`<datum>-2` …), übrige fünf Minor zurückgestellt (Ledger,
  PR-Text).
- Lokal grün: `node --test tests/test-app-migration.js` (76/76), `test-release-metadata.sh`,
  `test-migration-undecided.sh`. unbestätigt bis CI: übrige Suiten (jq fehlt lokal), Boot-Test.

### Fallen
- Fehlt `~/.claude.json`, liegt aber `~/.claude/backups/.claude.json.backup.*`, warnt jeder
  `claude`-Aufruf (Claude Code 2.1.119, lokal geprüft). Deshalb `.claude.json` nur 1:1 ersetzen.
- Lokaler Claude-Test in einem leeren Home unter Windows zieht die Anmeldung aus dem Windows-Speicher in
  die `.claude.json` (`oauthAccount`) – Test-Home danach löschen.

### Nächste Schritte
- PR-Text freigeben, PR, CI grün; danach Hauptsitzung: Merge, Release (`docs/release-notes-3.6.5.md`),
  HA-Update, Prüfung nach „Check after the update“.

### Empfohlene Skills
- `task-loop`, `release-weg`.

## 2026-11-06 (23) — 3.6.4 Paketnamen, Übernahme, Auffrischen, späte Übernahme (n30–n33)

### Stand
- Spec `docs/specs/2026-11-06-round-3.6.4-design.md`, Plan `docs/plans/2026-11-06-round-3.6.4.md`,
  Branch `fix/round-3.6.4` von `main` (v3.6.3). Freigabe des Users („Freigeben, mit RC“).
- n30: `persist-install --apk`; `APK_NAME_RE`/`PIP_SPEC_RE` in `run.sh` (`auto_install_packages`),
  gleiche Regeln in `scripts/app-migration/package-names.js` (detect + apply), Vergleichstabelle in
  `tests/test-package-names.sh`. Idee unsnow-iac (`08686e1e`, `83c6997e`).
- n31: `SETTING_KEYS` + `statusline`, `home_assistant_plugin`; ESJavadex' `enable_remote_control` →
  `remote_control` + Name „Home Assistant“; `setup_ha_plugin` liest ersatzweise `.addon-ha-plugin`.
- n32: `ha-statusline --refresh` wartet (`HA_STATUSLINE_REFRESH_WAIT`, 30 s), Hintergrund
  `--refresh-background`.
- n33: `/data/migration/undecided` (run.sh legt an, `cli.js detect` entfernt bei Entscheidung),
  `migration_offer_pending` prüft beide Dateien. CI-Attrappe beantwortet `/addons/self/info`, `/addons`.
- Neuer Listenpunkt n40 (späte Installation der alten App; nicht abgedeckt).
- Opus-Review: kein Critical, kein Important. Alle sechs Minor behoben (`3c5f7220`): liegen gebliebene
  Sperre beim Warten, `cli.js` eigenes try, DOCS/Options-Hinweise, mehr Tabellenzeilen, musl-Probe im
  Boot-Test.
- Lokal grün (Git Bash, jq 1.7.1 aus `.tmp/bin`): siehe Abschnitt Fallen für die Aufrufe.
- unbestätigt bis CI: `test-production-run.sh`, Boot-Test (undecided nach stummem Start, entfernt nach
  drittem Start).

### Fallen
- Bash-Suiten mit `TMPDIR=/d/…` laufen lassen, nicht `D:/…`: `mktemp -d` ohne `cd && pwd` liefert sonst
  `D:/…`, der `PATH`-Eintrag zerfällt am Doppelpunkt und `test-persist-install.sh` ruft das echte
  Windows-pip (hängt).
- Git Bash: Schreiben nach `.tmp/bin/jq` überschreibt `jq.exe`, wenn es existiert. Windows-jq deshalb
  als `jqwin.exe`, Wrapper `jq` mit `-b`.
- `claude plugin list` legt `~/.claude.json` an (lokal geprüft, Claude Code 2.1.119).

### Nächste Schritte
- PR-Text freigeben, PR, CI grün; danach Hauptsitzung: Merge, Release (`docs/release-notes-3.6.4.md`),
  HA-Update, Prüfung nach dem Ende-zu-Ende-Kriterium der Spec.

### Empfohlene Skills
- `task-loop`, `release-weg`.

## 2026-11-06 (22) — 3.6.3 erste Pane der Sitzung bekommt die persistenten Ordner vorn (n20)

### Stand
- Befund aus dem Live-Test 3.6.2 auf HA-Test: Shell aus dem Sitzungsmenü hatte die persistenten
  Ordner hinten. Ursache, Fix und Tests: Spec `docs/specs/2026-11-06-round-3.6.2-design.md`,
  Abschnitt „Nachtrag 3.6.3“. Branch `fix/round-3.6.3` von `main` (v3.6.2).
- Ursache belegt im tmux-3.7c-Quelltext (`spawn.c`): `PATH` der ersten Pane kommt vom
  nicht angehängten Client, nicht aus `-e`.
- Lokal grün: test-command-path (Fall 6 RED → GREEN), -library-path, -tmux-config, -startup-order,
  -release-metadata; shellcheck wie CI.
- unbestätigt bis CI: Boot-Test mit `/proc/<pane_pid>/environ`.

### Fallen
- `tmux show-environment` zeigt die Sitzungsumgebung, nicht was ein Pane-Prozess bekommt. Umgebung
  immer am Prozess (`/proc/<pid>/environ`) prüfen.

### Nächste Schritte
- PR-Text freigeben, PR, CI grün; dann Hauptsitzung: Merge, Release (`docs/release-notes-3.6.3.md`),
  HA-Update; Prüfung: Sitzungsmenü → 8, `echo $PATH` beginnt mit `/data/packages/bin`.

### Empfohlene Skills
- `task-loop`, `release-weg`.

## 2026-11-06 (21) — 3.6.2 Statuszeile, HA-Plugin, System-PATH, null-Optionen (p18, p19, n20, n21)

### Stand
- Spec `docs/specs/2026-11-06-round-3.6.2-design.md`, Plan `docs/plans/2026-11-06-round-3.6.2.md`,
  Branch `feat/round-3.6.2`. Freigabe des Users („Freigeben“; Statuszeile an, Plugin an).
- n21: `read_option` macht aus bashios `null` (`${2:-null}`, bashio 0.19.0 `lib/config.sh`) leer.
  Laut Supervisor-Quelltext (`apps/app.py`) füllt der Supervisor fehlende Optionen mit den
  Voreinstellungen auf, der Fall ist also selten.
- n20: `boot_path`/`terminal_path`, `PERSIST_PATHS`; Sitzung per `tmux new-session -e PATH=…`,
  Wrapper bekommt die Funktionen per `declare -f`. Übernahme-Dialog ruft `/usr/bin/node`.
  Idee unsnow-iac (`08686e1e`, `83c6997e`, Fork miczu71).
- p19: Plugin v2.1.4 (Commit `11ae886b`, MIT) im Image; `setup_ha_plugin` mit Merkdatei
  `~/.claude/plugins/.claude-workbench-ha-plugin`, R1 (offenes Übernahme-Angebot), R2
  (`options_readable`), CPU-Prüfung, eine Zeitlimit-Abbruch-Kette, von Hand entfernt bleibt entfernt.
- p18: `scripts/ha-statusline.sh` (ESJavadex, nsleigh, Stil susomejias), curl absolut mit
  `-q --noproxy '*'`; `setup_statusline` abgesichert, R1/R2.
- Lokal grün (Git Bash, jq 1.7.1 aus `.tmp/bin`): test-option-null, -command-path, -ha-plugin,
  -statusline, -library-path, -tmux-config, -option-timeout, -image-retention, -alpine-migration,
  -claude-assets, -npm-cache, -startup-timeouts, -startup-order, -release-metadata; shellcheck wie CI.
- Opus-Review: kein Critical. Behoben: I1 (CPU ohne x86-64-v2), M1 (unerwartete `list`-Form),
  M2 (von Hand entfernt), M4 (Abbruchkette), M5 (curlrc/Proxy), M6 (`node` im Dialog), M7
  (CI wartet auf die Hauszeile). Nicht übernommen: M3 (bashio schreibt auf `LOG_FD`, die Warnung
  bleibt sichtbar).
- unbestätigt bis CI: Boot-Test mit drittem Start (antwortender Supervisor), `claude plugin …` ohne
  Anmeldung, hadolint für den Plugin-Block, `test-production-run.sh`.

### Verworfen
- Platzhalter-Voreinstellung direkt an `statusline`: `[]` wäre von „unlesbar“ nicht zu unterscheiden.
- `settings.json` in `apply.js` zusammenführen (R1): größerer Eingriff in die Übernahme.

### Fallen
- Windows-jq schreibt CRLF: Wrapper mit `-b`. Git Bash wandelt `/d/…`-Argumente für native
  Programme in `D:/…` (jq `--arg`, curl `file://` braucht `cygpath -m`).
- Prozessstart unter Last bis 7 s: Zeitlimits in Tests nicht unter 10 s.
- Der Metadaten-Test verbietet „Claude Terminal“ in `run.sh`/`scripts`; Texte zur Übernahme neutral halten.

### Nächste Schritte
- PR-Text freigeben, PR, CI grün; danach Hauptsitzung: Merge, Release (Notes:
  `docs/release-notes-3.6.2.md`), HA-Update, Prod-Testplan aus der Spec („Ende-zu-Ende-Kriterium“).

### Empfohlene Skills
- `task-loop`, `release-weg`, `superpowers:systematic-debugging` bei rotem Boot-Test.

## 2026-11-05 (20) — 3.6.1 Start robuster (n11, n10)

### Stand
- Spec `docs/specs/2026-11-05-startup-3.6.1-design.md`, Plan `docs/plans/2026-11-05-startup-3.6.1.md`,
  Branch `fix/startup-3.6.1`. Freigabe des Users („Freigeben“, über die Hauptsitzung).
- n11: bashio 0.19.0 ruft curl ohne `--max-time` (Quelltext gelesen). `read_option` gibt bashio in
  der eigenen Befehlsersetzung eine `curl`-Funktion mit `--max-time 10`; nach einem Zeitlimit legt
  sie `/tmp/.claude-workbench-options-unanswered` an, die übrigen Abfragen nehmen sofort die
  Voreinstellung. `main` löscht die Merkdatei.
- n10: `run.sh` exportiert `LD_LIBRARY_PATH` nicht mehr. Die tmux-Sitzung `claude` bekommt
  `/data/packages/lib` über `tmux new-session -e` (in `start_web_terminal` und im Wrapper
  `tmux-claude`), Login-Shells weiter über das Profilskript. Idee von unsnow-iac (`08686e1e`).
- Neue Suiten `tests/test-option-timeout.sh`, `tests/test-library-path.sh` (lokal RED vor dem Fix,
  danach grün). CI-Boot-Test: Supervisor-Attrappe, die nie antwortet; zweiter Start mit kaputter
  `libstdc++` ohne Release-Wechsel, prüft `/proc/<pid>/environ` von node, ttyd, tmux-Server.
- Lokal grün: `test-option-timeout`, `test-library-path`, `test-tmux-config`, `test-alpine-migration`,
  `test-startup-order`, `test-startup-timeouts`, `test-image-retention`, `test-release-metadata`,
  Options-Teil von `test-production-run` isoliert; shellcheck wie CI.
- Opus-Review: keine Blocker. Behoben: verwaiste `sleep` des Test-Wächters, Bereitschafts-Warten
  auf die Supervisor-Attrappe, Fehlermeldung bei nicht schreibbarer Merkdatei, strengere Prüfung
  auf jede Form von `LD_LIBRARY_PATH=` in `run.sh`, `inherit_errexit` in `test-library-path`.
  Offen gelassen: doppeltes Literal `/data/packages/lib` im Wrapper (kommentiert, Test 3 sichert es).
- unbestätigt bis CI: Boot-Test mit beiden Szenarien, volle `run-tests.sh`.

### Verworfen
- `timeout` um die Abfrage: kann keine Funktion starten; über `bash -c` beendet es nur bash, das
  verwaiste curl hält die Pipe von `$(…)` offen, der Start hängt weiter.
- `CLAUDE_ENV_FILE`, damit Claude selbst ohne Bibliotheksordner läuft: Zusammenspiel mit
  SessionStart-Hooks nicht dokumentiert, MCP-Server und Hooks bekämen den Ordner nicht.

### Fallen
- `PATH` mit `D:/…`-Einträgen (aus `TMPDIR=D:/…`) zerfällt am Laufwerks-Doppelpunkt: in Tests
  Pfade über `cd … && pwd` in `/d/…`-Form bringen.
- `bash tests/test-startup-timeouts.sh` nicht mit `/c/WINDOWS/system32` vorn im `PATH` laufen lassen
  (Windows-`timeout`).

### Nächste Schritte
- Nach Merge: Prod-Testplan aus der Spec („Ende-zu-Ende-Kriterium“).
- Punkteliste: n20 „Beim Start die Programme des Systems vor den persistenten Programmen
  verwenden“ und n21 (leerer Sitzungsname für Remote Control) unter „Neu aufgetaucht“.

### Empfohlene Skills
- `task-loop`, `release-weg`, `superpowers:systematic-debugging` bei rotem Boot-Test.

## 2026-11-05 (19) — 3.6.0 Basis-Image Alpine 3.24 (p08)

### Stand
- Spec `docs/specs/2026-11-05-alpine-3.24-design.md`, Plan `docs/plans/2026-11-05-alpine-3.24.md`,
  Branch `chore/alpine-3.24`. Freigabe des Users mit 3.6.0 („Ja, mit 3.6.0“, über die Hauptsitzung).
- Wurzel der Startfalle belegt: bashio 0.19.0 im 3.24-Base setzt `shopt -s inherit_errexit`
  (hassio-addons/bashio#192); `bashio::config` scheitert dann bei unerreichbarer Supervisor-API.
  Zusätzlich gefunden: im Argument `"$(get_claude_launch_command)"` entstand still ein leerer
  Startbefehl.
- Umgesetzt: abgesicherte Option-Abfragen, `move_stale_persisted_libs`,
  `check_persisted_alpine_release`, `migrate_python_venv` mit `.reinstall-pending`,
  `FROM …/base:3.24` + `apk upgrade`, CI-Boot-Test `tests/ci-boot-smoke.sh` (amd64), CI auf Node 24.
- Lokal grün (Windows/Git Bash): `test-alpine-migration.sh`, `test-startup-order.sh`,
  `test-release-metadata.sh`, `test-startup-timeouts.sh`, `test-image-retention.sh`,
  `test-claude-assets.sh`, `test-npm-cache.sh`, `test-tmux-config.sh`, `test-auto-continue-cmd.sh`,
  der neue Option-Block aus `test-production-run.sh` isoliert; shellcheck wie CI.
- Opus-Review: Fund 1 (wichtig) bestätigt und behoben. Mit `x=$(bashio::config k d) || x=d` liefert
  bashio 0.19.0 eine **leere** Ausgabe mit Status 0, weil links von `||` errexit nicht greift. Neu ist
  deshalb `read_option` mit `${value:-default}`. `image_retention_days` löscht bei unlesbarem Wert
  nichts. Ebenfalls behoben: Pakete mit `direct_url.json`, Abbruch nach drei Starts, atomare Liste,
  Quarantäne ohne Überschreiben, Doku „falls vorhanden“ (persist-install kopiert praktisch nichts).
- unbestätigt bis CI: Boot-Test, Image-Builds amd64/aarch64, hadolint mit `apk upgrade`,
  `test-image-service.js` unter Node 24 (lokal alle 20 Tests grün, aber die Datei scheitert an einem
  `ECONNRESET` nach Testende im WebSocket-Test; vermutlich Windows, in der CI prüfen).

### Verworfen
- Nur warnen bei alten Bibliothekskopien (nsleighs Stand): eine Kopie vor node bricht das Panel,
  bevor jemand das Log liest.
- `bashio_self` (Umbenennung `bashio::addon.*`): wir rufen keine `addon.*`-Funktion auf.

### Fallen
- Drei Suiten laufen unter Windows schon auf `main` nicht: `test-production-run.sh` (Symlinks, keine
  Rechte), `test-startup-hardening.sh` (`apk`), `test-persist-install.sh`. Nur in der CI prüfbar;
  den neuen Block von `test-production-run.sh` isoliert in `.tmp/` laufen lassen.
- `PATH="/c/WINDOWS/system32:$PATH"` nur für Node-Tests: sonst greifen Windows-`find` und
  `timeout` in den Bash-Suiten.
- `set -e` ignoriert ein Scheitern links von `&&`: Prüfungen in Tests auf eigene Zeilen.
- Neue Test-Skripte im Index als ausführbar markieren (`git update-index --chmod=+x`),
  `run-tests.sh` ruft sie direkt auf.

### Nächste Schritte
- Opus-Review, PR-Text freigeben, PR, CI grün; danach übernimmt die Hauptsitzung Merge, Release
  und HA-Updates. Prod-Testplan: Spec, Abschnitt „Ende-zu-Ende-Kriterium“.
- Punkteliste: n10 (Bibliotheksordner vor den App-Diensten), n11 (Zeitlimit für die
  Options-Abfrage) unter „Neu aufgetaucht“.

### Empfohlene Skills
- `task-loop`, `release-weg`, `superpowers:systematic-debugging` bei rotem Boot-Test.

## 2026-11-05 (18) — 3.5.1 Tastenleiste: iPhone-Fix und Browser-Test

### Stand
- Spec `docs/specs/2026-11-05-key-bar-fixes-3.5.1-design.md`, Plan
  `docs/plans/2026-11-05-key-bar-fixes-3.5.1.md`, Branch `fix/key-bar-3.5.1`.
- Verifiziert lokal: `node --test tests/test-workbench-ui.js` 24/24, `tests/test-release-metadata.sh`,
  `tests/browser` (`npm test`) in Chromium und WebKit grün; gegen das Skript aus 3.5.0 scheitert
  WebKit (Tipp kommt nie an), ohne `mousedown`-Abbruch scheitert die Fokusprüfung.
- Umgesetzt: kein `pointerdown`-Abbruch mehr (ESJavadex/claude-code-ha@ab961533), CI-Job `browser`
  (Playwright 1.64.1, `ubuntu-24.04`), `-webkit-touch-callout: none`, Abstand zur Home-Leiste,
  ^C-Sperre per `aria-disabled`/`aria-label` mit Original-Wiederherstellung.
- Opus-Review: zwei Funde (Label-Rennen bei verspätetem Timer, nicht scheiterbare Fokusprüfung)
  behoben. CI-Ergebnis und PR: unbestätigt bis zum Lauf.
- unbestätigt: Callout-Verhalten und Home-Leisten-Abstand am echten iPhone (Handy-Test p04).

### Verworfen
- Auf `touchstart`/`pointerup` selbst senden statt auf `click` (größerer Eingriff, Doppelsenden).

### Fallen
- Playwright behandelt `aria-disabled` als „nicht aktiv“: der Zweit-Tap auf die gesperrte ^C-Taste
  braucht `tap({ force: true })`.
- Lokal Browser nur mit `PLAYWRIGHT_BROWSERS_PATH` und `npm_config_cache` unter `.tmp/` (nie C:).
- `browser` ist kein Pflicht-Check, solange er nicht in den Branch-Schutzregeln eingetragen ist.
- `env(safe-area-inset-bottom)` ist 0, wo iOS keinen Abstand meldet (kein `viewport-fit=cover`).

### Nächste Schritte
- Handy-Test auf Prod (p04), Tastenleiste hinter der iOS-Tastatur (p02).
- Check „Key bar in real browsers (Chromium, WebKit)“ in den Branch-Schutzregeln ergänzen.

### Empfohlene Skills
- `task-loop`, `pr-workflow`.

## 2026-10-12 (17) — 3.5.0 Tastenleiste für das Handy (erster PR-Weg)

### Stand
- Spec `docs/specs/2026-10-12-mobile-key-bar-3.5.0-design.md`, Plan
  `docs/plans/2026-10-12-mobile-key-bar-3.5.0.md`. Umgesetzt über Branch `feat/mobile-toolbar`
  und den ersten PR im neuen Weg: Eifel-Joe/claude-workbench#1, Merge `362e31e8` auf `main`,
  Release v3.5.0.
- Tasten Esc, ↑, ↓, ↵, ⇧Tab, ^C (2-s-Schutz) über der Bildschirmtastatur, nur auf Touch-Geräten
  (`any-pointer: coarse`); Logik in `workbench-ui.js` (`keySequence`, `createCtrlCGuard`,
  `installKeyBar`). Credits: mattbsea `ed215953`, weiting-tw `fe0a4ec9`, marcjay `f6674b77`.
- Offen: Handy-Test auf Prod (p04). Die Tastenleiste sendete auf dem iPhone nichts – das war
  erst nach dem Release bekannt, Korrektur in 3.5.1.

### Verworfen
- Siehe Spec (Tastenauswahl, Ort, ^C ohne Schutz).

### Fallen
- Die Unit-Tests simulieren den Browser nur; der `pointerdown`-Fehler auf WebKit blieb deshalb
  unentdeckt (und ein Test verlangte das falsche Verhalten). Seit 3.5.1 prüft `tests/browser`
  mit echten Touch-Taps.

### Nächste Schritte
- 3.5.1 (Folgeeintrag).

### Empfohlene Skills
- `task-loop`, `pr-workflow`.

## 2026-10-12 (16) — Prod 3.4.1, claude-ha geprüft, PR-Weg, offene Punkte bereinigt

### Stand
- HA-Prod 2026-10-09 21:02 auf 3.4.1 (Supervisor „successfully updated“, Health-Check alle ✓,
  keine `[auto-continue]`-Zeilen). `main` = `origin/main` = `c503a887`, alle Feature-Branches
  lokal und auf GitHub gelöscht.
- LayerTM/claude-ha geprüft (Assist-Integration „AI Agent“ mit Begleit-App LayerTM/ClaudeInHA):
  nicht mit unserer App nutzbar – `engines.py` erkennt nur Slugs `*_claude-code`,
  `config_flow.py` bricht sonst mit `unsupported_addon` ab, und die Integration braucht den
  Prompt-Server aus „ha-agent-core“ (`/api/prompt`, `/api/status`, `/api/usage`,
  `/api/account_limits`, Discovery, Option `api_token`). User macht Assist anders.
- Offene Punkte bereinigt: verworfen mit Begründung in `docs/FORK-SURVEY-heytcass.md`
  („Umsetzungsstand“); offen bleiben Mobil-Toolbar (als Nächstes), `map: share/addons` und
  ripgrep-Prüfung bei Bedarf, Auto-Continue-Bremse nur bei Nutzung.

### Verworfen
- claude-ha in unsere App einbauen (Slug-Wechsel = neue App, ha-agent-core als Dauer-Abhängigkeit).

### Fallen
- Arbeitsweise neu (User 2026-10-12): eigene Änderungen über GitHub-PR (Text vorher freigeben,
  CI am PR, Merge über GitHub). `DEVELOPMENT.md` gilt für externe Beitragende und bleibt
  unverändert (Podman, `/tmp`).

### Nächste Schritte
- Mobil-Toolbar Esc/Pfeile: Ablauf nach Skill `task-loop` (Spec, Plan, je mit Freigabe).

### Empfohlene Skills
- `task-loop`, `superpowers:brainstorming`.

## 2026-10-09 (15) — 3.4.0/3.4.1 umgesetzt, HA-Test bestanden, v3.4.1 veröffentlicht

### Stand
- Plan `docs/plans/2026-10-09-shift-enter-auto-continue-3.4.0.md` Task 1–10 umgesetzt
  (Subagenten je Task, zwei Code-Reviews mit Nachträgen in Spec und Plan). Merge 3.4.0
  `371b8d45`, Korrektur 3.4.1 Merge `21b8473e` = `origin/main`. CI grün: Branch-Läufe
  37940380829 (3.4.0) und 37969861639 (3.4.1, `ca7d4dae`, „version 3.4.1“, 45 Tests).
- HA-Test 3.4.1 (MCP-Update), Health-Check „Claude CLI runs: 2.1.295 ✓“. E2E laut Spec
  bestanden: Shift+Enter, Knopf an/aus, „limit detected … will send at 19:51“ → „sent
  "continue" to pane %0“ 19:51:08 (3.4.0) und 20:04:27 (3.4.1), Gegenprobe „switched off“.
- 3.4.1 = Uhrzeit mehr als 12 h voraus gilt als gerade vergangen (gefunden auf HA-Test:
  „Resets at 19:46“ um 19:46:07 erkannt → Plan für den nächsten Tag). Live geprüft:
  Meldung mit Uhrzeit 3 min in der Vergangenheit, erkannt 20:20:27, gesendet 20:21:27.
- HA-Prod noch auf 3.3.0 (Update durch den User). 3.4.0 bekommt kein eigenes Release;
  Notizen in `docs/release-notes-3.4.1.md`.

### Verworfen
- Neues Image derselben Version per `rebuild`: geht nur bei lokalen Apps, nicht aus dem
  GitHub-Store → Korrektur als 3.4.1.

### Fallen
- `git add a b nicht-vorhanden 2>/dev/null` bricht komplett ab und verschluckt den Grund:
  Commit `b3b11353` enthielt nur die Umbenennung der Release-Notes, der Code kam erst mit
  `ca7d4dae`. Nach jedem Commit `git show --stat` lesen.
- Windows-`netstat` meldet „ABHÖREN“, nicht „LISTENING“; Hintergrund-Server mit TaskStop
  beenden.
- Test-Server ohne `AUTO_CONTINUE_DIR` schrieben nach `D:\run` (behoben, gelöscht).
- Claude kommentiert `!echo`-Limitmeldungen („not a real notice“) – stört den Test nicht.
- `sed … | grep -q` unter `pipefail` ist ein Wettlauf (SIGPIPE → Exit 141): CI 37970222395
  auf `main` rot in `test-npm-cache.sh`. Behoben in `f32f935f` (`grep … > /dev/null`), auch
  in `test-image-retention.sh` und `test-startup-order.sh`. Neue Tests so nicht schreiben.
- Release v3.4.1 veröffentlicht (Tag auf `fc58583c`), CI `main` grün (37973723650).

### Nächste Schritte
- HA-Prod-Update auf 3.4.1 durch den User, danach Supervisor- und App-Log prüfen.
- Zurückgestellt (Memory Folgepunkt 24): Bremse nach erfolglosen Versuchen / Wochenlimit.

### Empfohlene Skills
- `superpowers:verification-before-completion` beim Prüfen des Prod-Updates.

## 2026-10-09 (14) — Spec + Plan 3.4.0 (Shift+Enter, Auto-Continue)

### Stand
- `main` = `origin/main` = `5e967c62`, CI 37923584334 grün.
- Branch `feat/auto-continue-3.4.0` (nur lokal): Spec
  `docs/specs/2026-10-09-shift-enter-auto-continue-3.4.0-design.md` und Plan
  `docs/plans/2026-10-09-shift-enter-auto-continue-3.4.0.md` (Commits `7f1ec367`,
  `5a7f2c72`), beide vom User freigegeben. Noch kein Produktionscode, alle
  Checkboxen offen.
- User-Entscheidungen: Auto-Continue mit Option als Anfangszustand **plus**
  Laufzeit-Schalter (Befehl `auto-continue`) **plus** Knopf im Panel-Header.
- Befund HA-Test (User, tmux/ps in der App): `pane_current_command` meldet für
  die Claude-Pane `bash` (Claude PID 354 in der Prozessgruppe von `bash -c`
  348); deshalb Filter über `tpgid` aus `/proc` (Spec, „Befunde“).
- ttyd 1.7.7 bündelt `@xterm/xterm` 5.4.0 mit `term.input()` (geprüft an
  `html/yarn.lock` und den Typings auf unpkg).

### Verworfen
- `pane_current_command` als Claude-Filter (siehe oben).
- mattbseas Zeit-Toleranz/12-h-Stale-Logik: passt nicht zu 30-s-Abfragen des
  Bildschirms; ersetzt durch Text-Signatur (Spec).
- JSON-Statusdatei für den Befehl (jq lokal nicht vorhanden) → Klartext.

### Fallen
- Lokal kein tmux und kein jq: alles gegen Attrappen testen.
- Ein App-Neustart beendet die tmux-Session (Container-Neustart) – meine
  gegenteilige Aussage im Chat war falsch.
- Lokaler Branch `feat/safer-defaults-3.3.0` ist ein Rest (bereits gemergt).

### Nächste Schritte
- Plan Task 1–11 umsetzen (frische Sitzung), Start mit Task 1.

### Empfohlene Skills
- `superpowers:subagent-driven-development` bzw. `superpowers:executing-plans`,
  pro Task `superpowers:test-driven-development`, am Ende
  `superpowers:requesting-code-review`.

## 2026-10-09 (13) — Release 3.3.0 (claude-doctor, tmux, Sicherheits-Doku, Runner)

### Stand
- Plan `docs/plans/2026-10-09-safer-defaults-3.3.0.md` komplett umgesetzt
  (TDD, ein Commit je Task). Merge `f09a0afd`, Release-Commit `ad5c4db3`,
  Tag und GitHub-Release `v3.3.0` „3.3.0 — claude-doctor, own tmux settings,
  honest security notes“ (Latest). CI grün: Branch 37920646911, `main`
  37920921642 und 37921617456; alle Jobs auf Runner-Image `ubuntu-24.04`,
  Image-Service unter Linux 15/0.
- Code-Review per Subagent: Health-Check lief vor `setup_persistent_claude`
  (prüfte womöglich eine andere Binary) → jetzt danach; Schwester-Pfad
  node/npm (`local v=$(…)` verschluckte den Status) → gemeinsamer Helfer
  `run_version_check`/`report_version_check`, stdin aus `/dev/null`
  (Gegenprobe rot); Nachtrag in der Spec.
- HA-Test 3.3.0 (MCP-Update 13:01): Log „Claude CLI runs: 2.1.295 (Claude
  Code) ✓“ nach dem Override; User: `claude-doctor` im Terminal liefert
  dieselben Checks; `~/.tmux.conf.local` mit `status-bg colour22` färbt die
  Leiste grün (tmux expandiert `~`).
- HA-Prod 3.3.0 (User, 13:22): Supervisor „successfully updated“, App-Log
  sauber, Health-Check alle ✓.

### Verworfen
- `timeout -k 2` im Health-Check (kein Bedarf, coreutils-timeout beendet die
  Prozessgruppe).

### Fallen
- Store auf HA-Prod kannte 3.3.0 erst nach „Nach Updates suchen“
  (`version_latest` blieb 3.2.0).
- Ein Test „stdin ist kein Terminal“ mit `[ -t 0 ]` wird im Bash-Tool nie rot
  (kein TTY) – stattdessen prüfen, ob die Kind-Binary Eingaben lesen kann.
- HA-Test und HA-Prod zeigen Claude unterschiedlich (Statuszeile, 1M-Kontext,
  Eingabe unten auf Prod): Einstellungen in `/data/home/.claude/` je
  Installation, nicht die App. User: egal.

### Nächste Schritte
- Offene Punkte aus `docs/FORK-SURVEY-heytcass.md` („Umsetzungsstand“) und
  Memory: Boot-Smoke-Test in der CI (heytcass `d50e6c0`), `claude_extra_args`,
  Mobil-Toolbar, `working_directory`, `permissions.deny`, Log-Rauschen
  „Proxy error“ beim Start, Auth-Helper-Pipe-Frage, „erst prüfen“-Punkte.

### Empfohlene Skills
- `task-loop` für den nächsten Punkt.

## 2026-10-09 (12) — Spec + Plan 3.3.0 (CI-Runner, claude-doctor, tmux, Sicherheits-Doku)

### Stand
- `main` = `origin/main` = `d2db73b9`, CI 37909804599 grün.
- Branch `feat/safer-defaults-3.3.0` (nur lokal): Spec
  `docs/specs/2026-10-09-safer-defaults-3.3.0-design.md` (`44a07dd4`) und Plan
  `docs/plans/2026-10-09-safer-defaults-3.3.0.md` (`627474e2`), beide vom User
  freigegeben. Noch kein Produktionscode, alle Checkboxen offen.
- Bündel aus den offenen Punkten: 4c (Runner `ubuntu-24.04`, Frist 2026-10-19),
  2b (Health-Check startet `claude --version`, `claude-doctor`), 2c
  (Sicherheits-Doku), 1g (no-cache), 1b (`~/.tmux.conf.local`).
- Aussage „jeder angemeldete HA-User kann das Panel öffnen“ im Code geprüft
  (Core `dev` @ `bc163ce175`, Supervisor `main` @ `2760df9b88`; Details in der Spec).

### Verworfen
- Health-Check-Gegentest mit Nicht-Admin-User auf HA-Test (User wählte
  Code-Prüfung statt Live-Test).

### Fallen
- `SESSION-STAND.md`: „Abschnitt 11“ ist `## 2026-10-09 (11) …` oben in der
  Datei, nicht eine Überschrift `## 11`.
- README behauptete Zugriff auf `/addons`; gemappt ist `all_app_configs`
  (`/addon_configs`) – im Plan Task 6 mit korrigiert.

### Nächste Schritte
- Plan Task 1–8 umsetzen (frische Sitzung), Start mit Task 1.

### Empfohlene Skills
- `superpowers:executing-plans` bzw. `superpowers:subagent-driven-development`,
  pro Task `superpowers:test-driven-development`, am Ende
  `superpowers:requesting-code-review`.

## 2026-10-09 (11) — Release 3.2.0 (Fork-Fixes, Bilder-Aufräumen)

### Stand
- Plan `docs/plans/2026-10-09-fork-fixes-3.2.0.md` komplett umgesetzt (TDD,
  RED/GREEN-Commits). Merge `7aa35ca0`, Release-Titel-Fix `cadd1d38`, Tag und
  GitHub-Release `v3.2.0` „3.2.0 — Cleaner backups, a panel that comes up
  first“. CI grün: Branch 37907770615, `main` 37908298432 und 37909296560
  (Image-Service-Suite unter Linux 14/0 – der ECONNRESET-Fehlschlag ist
  Windows-only).
- Code-Review per Subagent: I1 (Health-Check-Netzproben verzögerten das
  Panel bis ~45 s offline) → Health-Check läuft jetzt nach dem Bild-Service;
  M1 Obergrenze 3650 (BusyBox-find 32 Bit); M2 Kopieren/Aufräumen brechen den
  Start nicht mehr ab; Texte präzisiert.
- HA-Test 3.2.0 (Update per MCP 11:00): „Removed 1 uploaded image(s) older
  than 30 day(s)“, Bild-Service healthy vor Health-Check und Claude-Update,
  Health-Check-Zusammenfassung, Skills „up to date“; User: `pasted-old.png`
  weg, `pasted-new.png` da, `SKILL-OK`, neues Bild
  `pasted-1791536787576-150d9996.png`.
- HA-Prod 3.2.0 (User, 11:09): Logs per MCP sauber, keine alten Bilder.
- `docs/FORK-SURVEY-heytcass.md` (vier Teilberichte + Umsetzungsstand);
  `refs/hk/*` gelöscht, `.tmp/` geleert.

### Verworfen
- Credit-Kommentare mit Repo-Namen `owine/claude-terminal-home-assistant`
  im App-Code: `tests/test-release-metadata.sh` verbietet „claude-terminal“
  dort → „owine's fork, PR #…“; voller Name nur in CHANGELOG/Release-Notes.

### Fallen
- Tests für „Funktion darf den Start nicht abbrechen“ nie mit `|| fail`
  aufrufen: das schaltet errexit in der Funktion ab und verdeckt den Abbruch.
- GNU-find (Git Bash, CI) zeigt den 32-Bit-Überlauf von BusyBox-find nicht;
  Ablehnung mit Warnung prüfen statt „nichts gelöscht“.
- `gh release view --json isLatest` gibt es nicht (Exit 1 nach erfolgreichem
  Release) – `gh release list` zeigt „Latest“.
- unbestätigt: Startseite „Claude Workbench is starting…“ live nicht gesehen –
  ein offener Terminal-Tab verbindet sich selbst neu; erscheint nur bei
  frischem Laden während des Starts (automatisch getestet).

### Nächste Schritte
- Offene Ideen aus `docs/FORK-SURVEY-heytcass.md` (Umsetzungsstand) und
  heytcass-Reste (Boot-Smoke-Test in der CI, Health-Check mit
  `claude --version`, Sicherheits-Doku) – neue Spec.
- Log-Rauschen „Proxy error … ECONNREFUSED“ während des Starts dämpfen.
- Offene Frage: Auth-Helper `echo code | claude` – funktioniert der Login so?
- CI: `ubuntu-latest` wechselt ab 2026-10-19 auf Ubuntu 26.

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.

## 2026-10-09 (10) — heytcass-Forks gesichtet, Spec + Plan 3.2.0

### Stand
- HA-Prod 09:19 auf 3.1.3 (User), Supervisor- und App-Log per MCP geprüft
  („Removed the old npm cache …“ einmal, keine Fehler). Backup-Vergleich
  belegt: „Claude Workbench 3.1.2“ 553.666.560 B → manuelles App-Backup
  „Claude Workbench Test“ (3.1.3) 443.412.480 B, −110 MB.
- Remote- und lokaler Branch `fix/backup-cache-auth-api` gelöscht.
- Alle 104 Forks von heytcass/home-assistant-addons gesichtet: 58 mit eigenen
  Commits, 1.092 am Claude-Add-on, CI oder Tests. Berichte der vier
  Subagenten in `.tmp/hk-report-1..4.md` (gitignored, NICHT löschen, bevor
  der User über die Übernahme ins Repo entschieden hat — Plan Task 9 Step 9).
  Fork-Branches liegen als `refs/hk/<owner>/<branch>` im Repo (166 Refs).
- Branch `feat/fork-fixes-3.2.0` (nur lokal): Spec
  `docs/specs/2026-10-09-fork-fixes-3.2.0-design.md` und Plan
  `docs/plans/2026-10-09-fork-fixes-3.2.0.md`, beide vom User freigegeben.
  Noch kein Produktionscode.

### Verworfen
- Patch-ID je Commit in einer Schleife (zwei Git-Prozesse pro Commit, über
  20 min) → ein `git log -p --stdin | git patch-id` für alle Commits, 38 s.

### Fallen
- `gh api …/compare` scheitert bei Forks mit abweichendem Repo-Namen
  (cabinlab, evandepol, petterl/repo) → per Fetch einbezogen.
- Subagenten-Befunde über unseren Code vor dem Weitergeben selbst prüfen
  (alle bestätigt: `health-check.sh:158-163`, `run.sh:759/811-815`,
  `server.js:42`, `run.sh:179-185`, `claude-auth-helper.sh:36`,
  `persist-install:104-106`).

### Nächste Schritte
- Plan `docs/plans/2026-10-09-fork-fixes-3.2.0.md` ab Task 1 umsetzen, auf
  Branch `feat/fork-fixes-3.2.0`.
- Danach (eigene Spec): weitere Fork-Ideen (`claude_extra_args`,
  `~/.tmux.conf.local`, Mobil-Toolbar, `working_directory`, `map: share`,
  `permissions.deny`, Shift+Enter, ripgrep prüfen) und heytcass-Reste.

### Empfohlene Skills
- `superpowers:subagent-driven-development` oder `superpowers:executing-plans`,
  pro Task `superpowers:test-driven-development`; `code-doku` für Kommentare.

## 2026-10-09 (9) — Release 3.1.3 (aus dem heytcass-Original)

### Stand
- heytcass/home-assistant-addons gesichtet (Remote `heytcass`, 71 Commits
  seit der Abspaltung `fa10282`); Ergebnis als Folgepunkt 20 im Memory
  `claude-code-ha-followups`.
- Spec `docs/specs/2026-10-09-backup-cache-auth-api-design.md`, Plan
  `docs/plans/2026-10-09-backup-cache-auth-api.md`. Auf `main` (`b42963a`),
  Tag/Release `v3.1.3`. CI grün: Branch 37894699879, `main` 37895096647
  (inkl. neuer Suite `tests/test-npm-cache.sh`).
- `auth_api` entfernt (Metadaten-Test verhindert Rückkehr); npm-Cache per
  `setup_npm_cache` nach `/tmp/npm-cache`, alter `/data/home/.npm` wird beim
  Start einmal gelöscht; Profil exportiert dieselbe Variable. Credits an
  heytcass in CHANGELOG und Release-Notes.
- Entscheidung A (Cache nach `/tmp`) statt B (`backup_exclude`) nach Messung
  auf HA-Test: Update mit leerem Cache 19,1 s / 113 MB, mit warmem 2,9 s.
- HA-Test 3.1.3 (Update per MCP 08:46): Log „Removed the old npm cache …“
  einmal, Update beim Start 08:46:34–08:46:54, `auth_api: false`, healthy.
  User: `/data/home/.npm` weg, `npm_config_cache=/tmp/npm-cache`,
  `/tmp/npm-cache` 113 MB; Picker-Punkt 7 „changed 2 packages in 3s“
  (erbt den Cache über tmux).
- Offen: HA-Prod-Update (User) und Backup-Vergleich dort (siehe Plan,
  Task 4 Step 6). Das MCP-Update auf Test legte kein automatisches Backup an.

### Verworfen
- `backup_exclude` (Variante B), `npm_config_cache` zusätzlich im Picker
  setzen, `npm cache clean`.

### Fallen
- `"$B\\$cache"` in Bash ergab den Ordner `npmprobe$cache` — Pfade für
  Windows-npm mit Vorwärts-Schrägstrichen (`D:/…`) bauen.
- Foreground-`sleep` ist im Bash-Tool gesperrt; Warten per
  `run_in_background`.
- MCP `ha_manage_backup` create macht nur Voll-Backups, kein Teil-Backup
  einer App.

### Nächste Schritte
- HA-Prod auf 3.1.3 (User), danach Logs per MCP; später Teil-Backup der App
  und Größenvergleich mit „Claude Workbench 3.1.2“.
- Remote-Branch `fix/backup-cache-auth-api` löschen (Freigabe).
- Weitere heytcass-Punkte (Folgepunkt 20): Boot-Smoke-Test in der CI,
  Health-Check mit `claude --version` und CPU-Gate, Sicherheits-Doku.

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.

## 2026-10-07 (8) — Release 3.1.2 (Picker-Label) und Fork-🟡-Entscheidungen

### Stand
- Spec `docs/specs/2026-10-07-picker-update-label-design.md`, Plan
  `docs/plans/2026-10-07-picker-update-label.md`. Auf `main` (`7a810b3`),
  Tag/Release `v3.1.2`. CI grün: Branch 37625705821, `main` 37626581553.
- `update_menu_label` sagt bei unbekannter installierter Version nicht mehr
  „up to date“ (CPU ohne x86-64-v2, fehlende Binary). Review fand den
  Spiegelfall „Fehlertext statt Version“ (`(Error:, up to date)`), per Test
  belegt und in `get_installed_version` behoben (`5ef3dea`).
- HA-Test 3.1.2 (Update per MCP 15:14): Log „CPU meets …“, „All checks
  passed“, Image-Service healthy; Picker (User-Screenshot) zeigt
  „Update Claude Code (2.1.292, up to date)“, Update über Punkt 7 läuft,
  Claude startet. CPU-Zweig nur per Unit-Test (HA-Test auf `host`).
- HA-Prod 3.1.2 (Update durch User, 15:20:08): Backup vorher, Log „CPU
  meets …“, Python-Pakete da, Image-Service healthy, keine neuen Warnungen.
- Fork-Survey-🟡 alle zurückgestellt (Begründungen im Memory
  `claude-code-ha-followups`): scholarnemo API-Optionen, marcjay HA-MCP
  (SSH/Telegram verworfen), Moulbi Paket-Persistenz (kleine Variante
  besprochen, offen: Alt-Kopien in `/data/packages/bin|lib`; `hassio_role`
  nicht entschieden). Neuer Folgepunkt 19: neue Fork-Runde.

### Verworfen
- Update-Menüpunkt auf nicht unterstützten CPUs ausblenden (Menünummern),
  installierte Version aus `package.json` lesen (Zusatzpfad ohne Nutzen).

### Fallen
- Review-Minor-Befunde nicht übernommen: leere `--version`-Ausgabe mit
  Exit 0 lässt Versionszeile/Update-Meldung leer (schon auf `main` so);
  kein Test für „latest unknown“.
- CI-Hinweis: `ubuntu-latest` wird ab 2026-10-19 Ubuntu 26 (Probe in 2.3.3
  war grün).

### Nächste Schritte
- 3.1.3 aus dem heytcass-Original (Remote `heytcass`; Sichtung als
  Folgepunkt 20 im Memory `claude-code-ha-followups`): `auth_api` entfernen,
  npm-Cache aus den Backups. Branch `fix/backup-cache-auth-api`. Vor der Spec:
  npm-Messung im Container auf HA-Test (Befehl im Memory), dann Variante A
  (Cache nach `/tmp`) oder B (`backup_exclude`) entscheiden. Credits an
  heytcass (Memory `credit-adopted-ideas`).
- Danach: Boot-Smoke-Test in der CI, Health-Check mit `claude --version`,
  Sicherheits-Doku (alles Folgepunkt 20).

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.

## 2026-10-07 (7) — Release 3.1.1 (Folgepunkt 3: CPU ohne x86-64-v2)

### Stand
- Spec `docs/specs/2026-10-07-cpu-x86-64-v2-check-design.md`, Plan
  `docs/plans/2026-10-07-cpu-x86-64-v2-check.md`. Auf `main` (`b477063`),
  Tag/Release `v3.1.1`. CI grün: Branch 37611402653, `main` 37612034914.
- Belegt (HA-Test, Proxmox-CPU-Typ umgestellt): Claude Code 2.1.292 läuft auf
  `x86-64-v2-AES` (popcnt, sse4_2, kein avx/avx2), hängt auf `kvm64`.
  Anforderung ist x86-64-v2, nicht AVX2. Keine baseline-Binary bei
  Anthropic; npm-Paket ist Wrapper um dieselbe Binary.
- `scripts/cpu-check.sh`, eingebunden in Health-Check, Autostart,
  `setup_persistent_claude` und Session-Picker (alle Claude-Aufrufe inkl.
  Auth-Helper und Versionsanzeige). Review fand Auth-Helper und
  Persistent-Smoke-Test, beide nachgezogen.
- HA-Test 3.1.1: `kvm64` → Log-Warnungen, Picker mit „not supported on this
  CPU“, Menüpunkt 1 erklärt, Bash/`ha`/`gh` laufen; `host` → „CPU meets
  Claude Code's requirements ✓“, Claude startet (User). HA-Test steht jetzt
  auf CPU-Typ `host`.
- HA-Prod 3.1.1 (Update durch User, 13:15:41): Log „CPU meets Claude Code's
  requirements ✓“, Image-Service healthy, keine CPU-Warnung.

### Verworfen
- Prüfung auf AVX2 (belegt falsch), `install.sh` im Dockerfile überspringen
  (npm liefert dieselbe Binary), nur Log-Warnung (Panel hinge weiter).

### Fallen
- GitHub startete für einen Push zwei CI-Läufe; `cancel-in-progress` brach
  den ersten ab (`cancelled`, nicht rot) — auf den zweiten Lauf schauen.
- Session-Picker ist nicht `set -u`-fest; im Test `set +u` vor dem Sourcen.
- Menünummer der Bash ist 7 oder 8 (je nach `use_persistent_claude`) — in
  Anleitungen den Namen „Drop to bash shell“ nennen.
- `tests/test-production-run.sh` scheitert lokal unter Windows (auch auf
  `main`), in der CI grün.

### Nächste Schritte
- Kleinpunkt: Picker-Menüpunkt „Update Claude Code“ zeigt auf CPUs ohne
  x86-64-v2 „(<neueste>, up to date)“, weil die installierte Version nicht
  abgefragt wird — irreführend, harmlos.
- Folgepunkt 7 (Fork-Survey 🟡) im Memory `claude-code-ha-followups`.

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.

## 2026-10-07 (6) — Release 3.1.0 (Folgepunkte 15, 17, 18; Issues)

### Stand
- Spec `docs/specs/2026-10-07-proxy-map-translations-design.md`, Plan
  `docs/plans/2026-10-07-proxy-map-translations.md`. Auf `main` (`bbeba7b`),
  Tag/Release `v3.1.0`. CI grün: Branch 37607065722, `main` 37607502832
  (Image-Service-Suite unter Node 22 `# pass 13`, inkl. „keine Warnung“).
- `http-proxy-middleware` 4.2 (statt 2.0.10, `http-proxy` raus, `httpxy`),
  `engines.node >=22.15`; Review fand einen echten Absturz (502 nach
  gesendeten Headern → `ERR_HTTP_HEADERS_SENT`), per Test reproduziert und
  behoben (`2429c6b`).
- `map`: `homeassistant_config` mit `path: /config`; Übersetzungen
  `claude-workbench/translations/{en,de}.yaml` für alle 9 Optionen.
- Version 3.1.0 statt 3.0.1 (neues Feature → Minor, Review-Hinweis, User).
- GitHub: Issues eingeschaltet, Vorlagen `.github/ISSUE_TEMPLATE/`
  (Bug, Feature, Verweis auf anthropics/claude-code); Auswahlseite vom User
  bestätigt.
- HA-Test 3.1.0: keine `map`-Warnung seit Store-Reload 12:28, kein `DEP0060`
  nach Panel-Nutzung (3.0.0 hatte es um 11:36:23), `/config` ok, deutsche
  Erklärungen sichtbar (User).
- HA-Prod 3.1.0 (Update durch User, 12:32:04): kein `DEP0060` nach
  Panel-Nutzung, keine `map`-Warnung für Claude Workbench beim Store-Reload
  12:31:32 (nur noch für fremde Apps Ism7MQTT, ESPHome-Legacy). Alte
  Repository-Einträge (`6ef0b4d0`, ESJavadex, heytcass) vom User entfernt.

### Verworfen
- `http-proxy` per npm-`overrides` auf `http-proxy-3` umbiegen (Alias-Trick,
  bleibt auf hpm 2); `--no-deprecation` (versteckt nur).
- `homeassistant_config` ohne `path` (Mount wanderte nach `/homeassistant`).

### Fallen
- `git checkout -- .` bei einer Gegenprobe setzte auch noch nicht committete
  Test-Änderungen zurück; Gegenproben nur auf einzelnen Dateien rückgängig
  machen oder vorher committen.
- Heredoc + Python-Regex mit Backslashes → wieder verstümmelt; Edit-Tool nehmen.
- `node --test tests/test-image-service.js` unter Windows: alle Tests pass,
  aber ein Datei-Fehlschlag durch nachlaufendes `ECONNRESET` (auch auf altem
  `main`); CI grün.
- DEP0060 erscheint erst beim ersten Proxy-Aufruf (Panel öffnen), nicht beim
  Start — Log-Prüfung erst nach Panel-Nutzung aussagekräftig.
- npm-Cache per `npm_config_cache` nach `.tmp/`.

### Nächste Schritte
- Folgepunkte im Memory `claude-code-ha-followups`: 3 (CPU ohne AVX2),
  7 (Fork-Survey 🟡).

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.

## 2026-10-07 (5) — Release 3.0.0: Claude Workbench (umgesetzt, Test + Prod)

### Stand
- Plan `docs/plans/2026-10-07-claude-workbench-rename.md` umgesetzt (Tasks
  1–13 abgehakt), gemergt nach `main` (`f80fd7f`), Tag/Release `v3.0.0`.
- GitHub-Repo umbenannt: `Eifel-Joe/claude-workbench` (alte URL → 301);
  lokales `origin` umgestellt. Das Repo ist bei GitHub kein Fork
  (`parent` leer) — Herkunft steht in README/DOCS/LICENSE.
- CI grün: Branch-Lauf 37600460758, `main` 37601028703 (Build aus
  `context: claude-workbench`, amd64 + aarch64).
- Code-Review per Subagent: wichtiger Befund umgesetzt (`37564be`): der alte
  Repository-Eintrag listet Workbench per Weiterleitung als
  `6ef0b4d0_claude_workbench`; Anleitung nennt `0e003122_claude_workbench`
  (Hash = sha1 der kleingeschriebenen Repo-URL, Metadaten-Test rechnet nach).
- HA-Test: `0e003122_claude_workbench` 3.0.0 installiert, Übernahme aus
  `6ef0b4d0_claude_terminal_pro` (alle 6 Punkte ok, Start ohne Login, vom
  User bestätigt), alte App deinstalliert und alter Repository-Eintrag
  entfernt (per MCP, Supervisor-Log 11:38:53/54). Store: Workbench einmal.
- HA-Prod (vom User): `0e003122_claude_workbench` 3.0.0 installiert, Übernahme
  11:49–11:50 alle Punkte ok inkl. „Python packages installed!“, Start ohne
  Login (User); `persist-install --list` zeigt fastmcp 4.0.11, pdfplumber
  0.11.10, pypdf 6.19.0, websocket-client 1.9.2 (166 MB). Alte App vom User
  deinstalliert (Supervisor-Log 11:52:27). Offen (User): alten
  Repository-Eintrag `6ef0b4d0` (…/claude-code-ha) auf Prod entfernen.

### Verworfen
- Siehe Abschnitt (4); zusätzlich: Übersetzungen und `map: config` nicht mehr
  in 3.0.0 aufgenommen (neue Folgepunkte).

### Fallen
- Store auf Prod hatte den alten Eintrag noch nicht neu eingelesen → Workbench
  erschien dort nur einmal (richtiger Eintrag `0e003122`).
- `gh release view --json isLatest` gibt es nicht (`gh release list` zeigt
  „Latest“).
- Image-Service-Tests lokal unter Windows: 9/9 pass, aber Exit 1 durch
  nachlaufendes `ECONNRESET` (auch auf altem `main`); CI grün.
- Mit `PATH="/c/WINDOWS/system32:$PATH"` greift Windows-`timeout` statt GNU.

### Nächste Schritte
- Neue Folgepunkte im Memory `claude-code-ha-followups`: 17 (Optionen ohne
  Erklärung — `claude-workbench/translations/en.yaml`/`de.yaml` fehlen),
  18 (Supervisor-Warnung „deprecated map option 'config'; use
  'homeassistant_config'“). Daneben 3, 7, 15.

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.

## 2026-10-07 (4) — Umbenennung in Claude Workbench: Spec + Plan

### Stand
- GitHub aufgeräumt: `main` gepusht (`fca0da7`), 9 gemergte Remote-Branches
  und 10 lokale gelöscht; `git ls-remote --heads origin` → nur `main`.
- Spec `docs/specs/2026-10-07-claude-workbench-rename-design.md` und Plan
  `docs/plans/2026-10-07-claude-workbench-rename.md` vom User freigegeben,
  auf Branch `feat/claude-workbench` (lokal, nicht gepusht; `bcfe8c8`,
  `4bd4928`). Noch keine Code-Änderung.
- Bestätigtes Logo: `docs/plans/2026-10-07-claude-workbench-logo-preview.png`.

### Verworfen
- Nur Anzeigename ändern (User will eigenen Slug), Übergangsversion der alten
  App, nachgezeichneter Funke (User wählte das Original), Ordner behalten.

### Fallen
- Nach dem Merge zeigt der alte HA-Repository-Eintrag per GitHub-Weiterleitung
  schon Claude Workbench → zweimal im Store bis zum Entfernen des alten
  Eintrags (erst möglich nach Deinstallation der alten App).
- Push meldet `git: 'credential-manager-core' is not a git command` —
  harmlos, Push klappt trotzdem.

### Nächste Schritte
- Plan ab Task 1 umsetzen (`docs/plans/2026-10-07-claude-workbench-rename.md`).
- Danach Folgepunkte im Memory `claude-code-ha-followups` (3, 7, 15).

### Empfohlene Skills
- `superpowers:executing-plans` oder `superpowers:subagent-driven-development`,
  pro Task `superpowers:test-driven-development`.

## 2026-10-07 (3) — Release 2.3.4 (Folgepunkte 9, 13, 14; Prod nachgezogen)

### Stand
- Spec `docs/specs/2026-10-07-github-redirect-cleanup-design.md`, Plan
  `docs/plans/2026-10-07-github-redirect-cleanup.md` (abgehakt). Auf `main`
  (`8c51581`), Tag/Release `v2.3.4`.
- CI grün: Branch-Lauf 37592072331, `main` 37592623079. Build-Log beider
  Architekturen: „Installing Home Assistant CLI 5.5.0“, „Installing GitHub CLI
  v2.102.0“ — ohne `api.github.com`.
- HA-Test auf 2.3.4 (`state: started`, Log fehlerfrei); vom User im
  App-Terminal: `persist-install --ha-cli --force` → v5.5.0, „ha runs ✓“;
  Kopie danach laut User per `rm` entfernt (Image-CLI gilt wieder).
- HA-Prod: vom User von 2.3.0 auf 2.3.3 und dann auf 2.3.4 aktualisiert; per
  MCP geprüft (Backup vor Update, `state: started`, Log fehlerfrei). Alte App
  `789f524e` ist deinstalliert.

### Verworfen
- GitHub-Token beim Build (Supervisor baut auf den Geräten ohne Token),
  Versions-Pinning (widerspricht „neueste Version“), `releases/latest/download`
  ohne Version (geht nicht für `gh`, `.ha-version` ginge verloren).
- Mac-Clipboard-Monitor auf Ingress umbauen (Einfügen im Terminal ersetzt ihn).

### Fallen
- Echtes `curl -f -w '%{url_effective}'` gibt die URL auch bei Exit 22 aus —
  der `|| resolved_url=""` in `persist-install` ist nötig; das Fake-`curl` im
  Test bildet das nach (Gegenprobe ohne Schutz fiel durch).
- Node 24 lokal meldet `ℹ pass`/`ℹ fail` statt `# pass`.
- Prod-Update per MCP blockiert der Auto-Mode-Klassifizierer („Production
  Deploy“) — der User startet Prod-Updates selbst.
- Docker-Cache: ein Versions-Bump ohne geänderte `RUN`-Zeilen baut in Sekunden
  aus dem Cache; HA-CLI/gh bleiben dann auf dem Stand des älteren Builds.

### Nächste Schritte
- Folgepunkte im Memory `claude-code-ha-followups`: 3 (CPU ohne AVX2),
  7 (Fork-Survey 🟡), 15 (Node-Warnung DEP0060 im Image-Service).
- Remote-Branch `fix/github-redirect-cleanup` kann gelöscht werden.

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.

## 2026-10-07 (2) — Release 2.3.3 (Folgepunkte 10–12, persist-install --ha-cli)

### Stand
- Spec `docs/specs/2026-10-07-cleanup-32bit-ci-design.md`, Plan
  `docs/plans/2026-10-07-cleanup-32bit-ci.md` (abgehakt). 2.3.1 (Bereinigung,
  CI), 2.3.2 (`ha --version` gibt es nicht) und 2.3.3 (Hinweis auf verdeckende
  Kopie) auf `main` (`ef6999e`); nur Tag/Release `v2.3.3` als Sammel-Release.
- CI grün auf `main` (Lauf 37587636406). Ubuntu-26.04-Probe grün
  (Lauf 37583213130); Actions auf Node-24-Majors, Tests auf Node 22.
- HA-Test auf 2.3.3; vom User im App-Terminal bestätigt: `--force` installiert
  v5.5.0 („ha runs ✓"), ohne `--force` ⚠️-Hinweis auf die Kopie (v5.5.0), nach
  `rm` wieder „Nothing to do".
- HA-Prod: laut User 2.2.2, nicht per MCP geprüft; Update nur mit Freigabe.

### Verworfen
- `persist-install --ha-cli` streichen (User wählte „neueste Version holen").
- `/config/` komplett in `.gitignore` (nur `/data/` ergänzt).
- Versionsdatei für die Image-CLI (Dockerfile-Änderung, nicht nötig).

### Fallen
- Die HA-CLI hat kein `--version` (4.x und 5.x, `cmd/root.go` ohne `Version`).
- Im Image gibt es `/usr/bin/ha`: ohne `--force` greift immer zuerst diese
  Prüfung; Tests überschreiben den Pfad mit `PERSIST_IMAGE_HA`.
- Git Bash hält Dateien nur mit Shebang für ausführbar — Test-Fakes brauchen eins.
- Eigene Kommentare mit `4.46.0`/`armv7` lösen den Metadaten-Schutz aus.
- api.github.com ohne Token: 403 durch Rate-Limit möglich (CI-Lauf
  37584251742, per Rerun grün) → Folgepunkt 13.
- Temp-Dateien nur unter `.tmp/` im Projekt (Memory `no-temp-files-on-c`);
  lokale Tests mit `TMPDIR`/`TMP`/`TEMP` darauf.

### Nächste Schritte
- HA-Prod auf 2.3.3 (Freigabe nötig).
- Folgepunkte im Memory `claude-code-ha-followups` (3, 7, 9, 13, 14).

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.

## 2026-10-07 — Release 2.3.0 (Dockerfile statt build.yaml, armv7 raus, Doku)

### Stand
- Spec `docs/specs/2026-10-07-dockerfile-build-design.md`, Plan
  `docs/plans/2026-10-07-dockerfile-build.md` (alle Schritte abgehakt). Gemergt
  nach `main` (`d016c71`), CI grün (Branch: Lauf 37548664129, main: 37549114833;
  Build-Log: `FROM ghcr.io/home-assistant/base:3.21`, Claude Code nativ
  installiert, Hadolint ohne DL3006 grün). Tag + GitHub-Release `v2.3.0`.
- HA-Test auf 2.3.0 (Update 2026-10-07 01:58): Supervisor-Build ohne
  `BUILD_FROM`, keine `build.yaml`-Warnung mehr (letzte 2026-10-06 17:45:31),
  `state: started`, App-Log ohne Fehler („Claude CLI is executable ✓").
  unbestätigt: `claude --version` im Terminal (User gab Release frei, Ausgabe
  nicht gezeigt).
- HA-Prod: laut User auf 2.2.2, nicht per MCP geprüft. Update auf 2.3.0 nur
  mit Freigabe.
- Lokal grün: `bash tests/test-release-metadata.sh` (2.3.0),
  `bash tests/test-startup-timeouts.sh`, ShellCheck; Clipboard (100) und
  Migration (57) vor dem Review-Commit `d2d8b0b`, der nur Doku/Metadaten-Test
  berührt.

### Verworfen
- armv7 über `${BUILD_ARCH}-base` behalten: Supervisor auf 32-Bit holt seit
  2025.12 keine App-Updates mehr, `armv7-base` seit 2025.11 eingefroren.
- `ARG BUILD_FROM` mit Default: ältere Supervisor übergeben ohne build.yaml
  `{arch}-base:latest` und würden Alpine still tauschen.
- Migrationsreste (Options-Pinning, pip-Versionen, `.egg-info`) bewusst nicht
  umgesetzt — Begründung in der Spec, Abschnitt 5.
- `options.json` für lokale Testläufe (weder unter `/config` noch `/data`):
  bashio liest Optionen über die Supervisor-API
  (`bashio::app.config` → `GET /addons/self/options/config`); lokal gelten die
  Standardwerte aus `run.sh`.

### Fallen
- `ghcr.io/home-assistant/base:3.21` enthält nur amd64/arm64 (Manifest geprüft).
- Supervisor-Quelle heißt jetzt `supervisor/apps/build.py` (nicht `addons/`).
- Lokal kein docker/podman/hadolint: Image-Build und Hadolint nur in der CI.
- Escapes: Heredocs über das Bash-Tool verstümmeln `\\` + Zeilenumbruch.
  Python-Skripte für Mehrzeilen-Ersetzungen mit dem Write-Tool anlegen und
  Backslashes über `chr(92)` bauen.
- Die Version steht seit 2.3.0 nur noch in `config.yaml` (plus README-Badge,
  vom Metadaten-Test geprüft) — `build.yaml` gibt es nicht mehr.

### Nächste Schritte
- HA-Prod auf 2.3.0 (Freigabe nötig).
- Folgepunkte im Memory `claude-code-ha-followups` (3, 7, 9–12).

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.

## 2026-10-06 — Releases 2.2.1 (klickbare Links) und 2.2.2 (Zeitgrenzen beim Start)

### Stand
- **2.2.1** (Folgepunkt 2): Plan `docs/plans/2026-10-06-terminal-link-click.md`,
  Spec `docs/specs/2026-10-06-terminal-link-click-design.md`. Auf `main`, Tag und
  GitHub-Release `v2.2.1`. HA-Test live vom User bestätigt: alle Zeilen des
  `/login`-Links öffnen die korrekte, vollständige URL.
- **2.2.2** (Folgepunkte 4 und 6): Plan `docs/plans/2026-10-06-startup-timeouts.md`,
  Spec `docs/specs/2026-10-06-startup-timeouts-design.md`. Auf `main` (`b081ad7`),
  CI grün (Lauf 37489708521, inkl. Image-Builds mit `coreutils`). HA-Test auf 2.2.2:
  App-Log „Persistent Claude override: update completed" nach 3 s, kein
  „timed out", Image-Service healthy, `state: started`. Tag/Release `v2.2.2`.
- Lokal: `bash tests/test-startup-timeouts.sh`, `bash tests/test-release-metadata.sh`,
  `node tests/test-terminal-clipboard.js` (100) grün; ShellCheck ohne Befund.
- Offen: HA-Prod steht auf 2.2.0 — Update nur nach ausdrücklicher Freigabe.

### Verworfen
- 2.2.1: nur `window.open` umleiten; ttyd-Addon über private xterm-Felder abschalten;
  Bruchstück über den ganzen Puffer auflösen (öffnete nach zweitem `/login` den
  falschen Link).
- 2.2.2: Netzwerk-Schritte in den Hintergrund verlegen (Claude könnte während des
  Binary-Tauschs starten); automatisches Aufräumen von npm-Resten (npm-Verhalten
  nach Abbruch unbelegt).

### Fallen
- `gh` ohne `--repo Eifel-Joe/claude-code-ha` zielt auf Upstream (404 bei `gh run`).
- `build.yaml` trägt die Version mit; `tests/test-release-metadata.sh` prüft das.
- HA-Basis-Image hat kein `coreutils`: BusyBox-`timeout` killt nur den direkten
  Prozess. Deshalb `coreutils` im Dockerfile — nicht entfernen.
- Browser-Pane führt `file://` nicht aus: Prüfstand über `python -m http.server`
  mit temporärer `.claude/launch.json` (nicht committen).
- HA-Update per MCP kann wegen des Image-Builds mit „Request timed out" antworten,
  obwohl der Build läuft: Supervisor-Log prüfen, nicht erneut auslösen.
- Update-Entität in HA Core hängt nach einem Supervisor-Update einige Minuten nach.
- `tests/test-production-run.sh` läuft lokal nicht (Symlinks); neue Bash-Tests
  daher in eigene, lokal lauffähige Suiten legen.

### Nächste Schritte
- HA-Prod auf 2.2.2 (Freigabe nötig).
- Übrige Folgepunkte: Memory `claude-code-ha-followups` (1, 3, 5, 7, 8).
- Veraltete `DEVELOPMENT.md` / `DEVELOPMENT_STATUS.md` (u. a. `/config/claude-config`).

### Empfohlene Skills
- `task-loop` für den nächsten Folgepunkt.
