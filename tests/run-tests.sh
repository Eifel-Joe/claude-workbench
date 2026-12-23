#!/usr/bin/env bash
set -euo pipefail

tests_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
repo_root=$(CDPATH= cd -- "$tests_dir/.." && pwd)

"$tests_dir/test-release-metadata.sh"
"$tests_dir/test-production-run.sh"
"$tests_dir/test-option-timeout.sh"
"$tests_dir/test-option-null.sh"
"$tests_dir/test-startup-timeouts.sh"
node "$tests_dir/test-terminal-clipboard.js"
node --test "$tests_dir/test-workbench-ui.js"
node --test "$tests_dir/test-viewport-fit.js"
node --test "$tests_dir/test-terminal-text-size.js"
node --test "$tests_dir/test-compose-field.js"
node --test "$tests_dir/test-app-migration.js"
node --test "$tests_dir/test-auto-continue.js"
node --test "$tests_dir/test-ingress-guard.js"
node --test "$tests_dir/test-login-notifier.js"
"$tests_dir/test-startup-hardening.sh"
"$tests_dir/test-persist-install.sh"
"$tests_dir/test-package-names.sh"
"$tests_dir/test-alpine-migration.sh"
"$tests_dir/test-cpu-check.sh"
"$tests_dir/test-native-claude.sh"
"$tests_dir/test-persistent-claude.sh"
"$tests_dir/test-backup-exclude.sh"
"$tests_dir/test-npm-cache.sh"
"$tests_dir/test-health-check.sh"
"$tests_dir/test-startup-order.sh"
"$tests_dir/test-claude-assets.sh"
"$tests_dir/test-auth-helper.sh"
"$tests_dir/test-session-picker.sh"
"$tests_dir/test-image-retention.sh"
"$tests_dir/test-tmux-config.sh"
"$tests_dir/test-library-path.sh"
"$tests_dir/test-command-path.sh"
"$tests_dir/test-auto-continue-cmd.sh"
"$tests_dir/test-login-notification-option.sh"
"$tests_dir/test-ha-plugin.sh"
"$tests_dir/test-statusline.sh"
"$tests_dir/test-migration-undecided.sh"

# The image service is the ingress entry point. Its suite needs node and the
# service's dependencies; skip loudly rather than pretend it ran.
service_dir="$repo_root/claude-workbench/image-service"
if ! command -v node >/dev/null 2>&1; then
    echo "SKIP: node not available, image service suite not run" >&2
elif [ ! -d "$service_dir/node_modules" ]; then
    echo "SKIP: run 'npm ci' in $service_dir to enable the image service suite" >&2
else
    node --test "$tests_dir/test-image-service.js"
fi

echo "All regression suites passed"
