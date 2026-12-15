# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-15

### Added
- Interactive Telegram Bot API commands (`/help`, `/list`, `/status`, `/add`, `/remove`, `/pause`, `/resume`, `/summary`) restricted to `NOTIFY_CHAT_ID`.
- Quiet hours support (`QUIET_HOURS`, `QUIET_HOURS_MODE=silent|mute`) evaluated in `TIMEZONE`.
- Daily presence summary & lightweight local JSON history (`ENABLE_DAILY_SUMMARY`, `DAILY_SUMMARY_TIME`, `HISTORY_FILE`).
- Optional secondary Webhook notifier (`WEBHOOK_URL`) with auto-formatting for Discord, Slack, and generic JSON (n8n/Zapier).
- `doctor` CLI diagnostics command (`tg-online-notifier doctor --send-test`).
- Public library entry point (`src/index.ts`) and shared Telegram helpers (`src/telegramHelpers.ts`).
- Windows `setup.bat` and Linux/macOS `start.sh` one-click launchers plus `.editorconfig`.
- Automated GitHub Release + optional npm publish workflow (`.github/workflows/release.yml`).

### Changed
- Upgraded `dotenv` to `18.0.10` with `quiet: true` enabled.
- Improved `init` wizard to detect existing `.env` files, offer current values as defaults, and allow keeping existing sessions.

## [1.0.0] - 2026-12-14

### Added
- Initial public release powered by `teleproto` (MTProto) event-driven `UserUpdate` listener.
- Delivery via Telegram Bot API or Saved Messages.
- `StatusTracker` with duplicate suppression, configurable cooldown, and offline duration formatting.
- Interactive `init` and `session` CLI commands, Windows `start.bat`, `app.js` + `/health` HTTP server, Docker, PM2, and `systemd` deployment templates.
