# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.1] - 2026-12-27

### Added
- Bilingual **English / Arabic (`EN / العربية`)** switcher with full **RTL** layout support in the Web Dashboard (`src/dashboardHtml.ts`).
- Live Web Dashboard preview screenshot in `docs/dashboard-preview.png` and `README.md`.

## [1.3.0] - 2026-12-27

### Added
- **24h Activity Timeline & Recent Events Feed** in the built-in Web Dashboard (`src/dashboardHtml.ts`, `src/history.ts`).
- **Dynamic Target Management from Dashboard** via `POST /api/targets` and `DELETE /api/targets/:id` (protected by `DASHBOARD_TOKEN` when set).
- **Multi-language notifications (`LOCALE=en|ar`)** via `src/i18n.ts` covering alerts, startup summaries, daily summaries, and test notifications.
- **Smart alert rules:** `NOTIFY_ONCE_PER_DAY` (alert only on first online session per day) and `MUTUAL_ONLINE_ALERT` (alert when 2+ tracked users overlap online).
- **Shared Node.js Hosting Bundle script** (`npm run bundle:hosting`) generating `release/tg-online-notifier-hosting.zip` ready for panel upload.

## [1.2.0] - 2026-12-16

### Added
- Built-in responsive **Web Dashboard** on `/` (`ENABLE_DASHBOARD`, `DASHBOARD_TOKEN`) with live target status, today's sessions/online time, Pause/Resume toggle, Send Summary trigger, and CSV download.
- CSV presence history export via `GET /api/export.csv` and `tg-online-notifier export-csv --out history.csv` (with spreadsheet formula-injection protection).
- Automated GitHub Container Registry (**GHCR**) Docker image builds (`ghcr.io/nexoraagency-eg/tg-online-notifier`) in `.github/workflows/release.yml`.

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
