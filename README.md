# tg-online-notifier

[![Node.js](https://img.shields.io/badge/node-%3E%3D20.0.0-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![CI](https://github.com/NexoraAgency-EG/tg-online-notifier/actions/workflows/ci.yml/badge.svg)](https://github.com/NexoraAgency-EG/tg-online-notifier/actions/workflows/ci.yml)

An open-source, lightweight, **event-driven** Node.js & TypeScript service that sends you a Telegram notification whenever specific Telegram users come **online** (and optionally when they go **offline**, including session duration).

> [!IMPORTANT]
> **Please read the [Limitations & Privacy Constraints](#limitations--privacy-constraints) before using this tool.**
> Standard Telegram bots (`@BotFather`) **cannot** access user online statuses. This project connects a **Telegram Userbot** (a real user account over MTProto via [`teleproto`](https://www.npmjs.com/package/teleproto)) to listen passively for presence events, and optionally delivers alerts through your own Bot API token.

---

## Table of Contents

- [Features](#features)
- [How It Works](#how-it-works)
- [Limitations & Privacy Constraints](#limitations--privacy-constraints)
- [Hosting Compatibility](#hosting-compatibility)
- [Quick Start (Local Installation)](#quick-start-local-installation)
- [Getting Your Credentials](#getting-your-credentials)
- [Deployment Guides](#deployment-guides)
  - [Option 1: Node.js Shared Hosting (cPanel / DirectAdmin / Passenger)](#option-1-nodejs-shared-hosting-cpanel--directadmin--passenger)
  - [Option 2: Docker & Docker Compose](#option-2-docker--docker-compose)
  - [Option 3: Linux VPS with PM2 or systemd](#option-3-linux-vps-with-pm2-or-systemd)
- [Configuration Reference](#configuration-reference)
- [Troubleshooting](#troubleshooting)
- [Development & Testing](#development--testing)
- [Authors & Contributors](#authors--contributors)
- [License](#license)

---

## Features

- **Purely Event-Driven (Zero Aggressive Polling):** Listens to Telegram `UpdateUserStatus` events over MTProto—no periodic `getFullUser` scraping loops.
- **Anti-Spam State Machine:** Tracks `offline -> online` and `online -> offline` transitions with configurable `COOLDOWN_SECONDS`, ignoring Telegram's periodic online-expiry refreshes.
- **Flexible Alert Delivery:**
  - Send clean HTML-formatted notifications through your own `@BotFather` bot (`BOT_TOKEN` + `NOTIFY_CHAT_ID`).
  - Or leave bot credentials empty to receive alerts in your account's **Saved Messages**.
  - Optional secondary **Webhook** delivery (`WEBHOOK_URL`) with auto-formatting for Discord, Slack, and generic JSON (n8n / Zapier).
- **Interactive Bot Commands:** Manage targets dynamically right from Telegram (`/list`, `/add`, `/remove`, `/pause`, `/resume`, `/summary`) when `BOT_TOKEN` is configured.
- **Quiet Hours & Daily Summary:** Silence or mute alerts overnight (`QUIET_HOURS`) and receive an automated end-of-day presence summary (`ENABLE_DAILY_SUMMARY`).
- **Built-in Web Dashboard & CSV Export:** Live status UI at `http://localhost:3000/` with **EN / العربية (RTL)** toggle, optional `DASHBOARD_TOKEN` protection, 24h activity timeline bars, live Recent Activity feed, Add/Remove target controls, Pause/Resume, and CSV history export (`GET /api/export.csv` or `npm run export-csv`).
- **Multi-Language & Smart Alert Rules:** English & Arabic notification templates (`LOCALE=en|ar`), once-per-day mode (`NOTIFY_ONCE_PER_DAY=true`), and mutual-online overlap alerts (`MUTUAL_ONLINE_ALERT=true`).
- **Optional Offline Alerts + Duration:** Enable `NOTIFY_OFFLINE=true` to see when a tracked user goes offline and how long they stayed online.
- **Multi-Target Tracking:** Monitor one or multiple users via `@username`, phone number, or numeric Telegram ID.
- **Interactive Setup & Diagnostics:** `init` wizard to generate `.env` + `TG_SESSION_STRING`, and `doctor` to verify connectivity and target visibility before running.
- **Shared Hosting & Cloud Ready:** Includes `app.js` startup file and `/health` + Web Dashboard HTTP server for Phusion Passenger / Node.js hosting panels, plus pre-built GHCR Docker images, `docker-compose.yml`, PM2, and `systemd` configs.

---

## Dashboard Preview

![tg-online-notifier Web Dashboard](docs/dashboard-preview.png)

---

## How It Works

```mermaid
flowchart LR
    TG["Telegram MTProto Servers"] -- "UpdateUserStatus (Event)" --> UB["Userbot Client (Teleproto)"]
    UB --> ST["StatusTracker (State & Cooldown)"]
    ST -- "Online / Offline Alert" --> N{"Notifier"}
    N -- "BOT_TOKEN set" --> BOT["Telegram Bot API -> Your Chat"]
    N -- "BOT_TOKEN empty" --> ME["Account Saved Messages"]
    HS["HTTP /health Server (Optional)"] -. "Readiness & Uptime" .-> ST
```

---

## Limitations & Privacy Constraints

Before deploying, understand Telegram's platform rules and technical boundaries:

1. **Standard Bot API Alone Cannot Track Presence:**
   Bots created via `@BotFather` do not receive `UpdateUserStatus` or `Last Seen` data from Telegram. A Userbot session (`TG_SESSION_STRING`) on a real Telegram account is required.
2. **Target Privacy Settings Are Respected:**
   If the target user sets **Privacy -> Last Seen & Online** to **Nobody** (or **My Contacts** while excluding your monitoring account), Telegram withholds exact online/offline timestamps and only exposes coarse buckets (`UserStatusRecently`, `UserStatusLastWeek`, etc.). This tool **cannot** and **does not** bypass Telegram privacy settings.
3. **Telegram Reciprocity Rule:**
   Telegram enforces mutual visibility: if the monitoring account itself hides its **Last Seen & Online** status, Telegram prevents it from seeing anyone else's exact online status. Ensure the monitoring account's Last Seen is visible to the target.
4. **Entity Resolution:**
   The monitoring account must be able to resolve each target (via a public `@username`, saved phone contact, or shared group/chat for numeric IDs).
5. **Account Safety & Terms of Service:**
   - Automating a regular user account carries inherent risk under Telegram's Terms of Service if abused.
   - This project intentionally avoids polling loops and only listens to passive server-pushed events to minimize API load.
   - **Recommendation:** Use a secondary Telegram account rather than your primary personal account.
6. **Credential Security:**
   Your `TG_SESSION_STRING` grants full access to that Telegram account. Never commit `.env` to Git, never share session strings, and revoke compromised sessions via **Telegram -> Settings -> Devices**.

---

## Hosting Compatibility

| Hosting Type | Supported? | Notes |
| --- | --- | --- |
| **Linux VPS (Hostinger VPS, DigitalOcean, Hetzner, etc.)** | **Yes (Recommended)** | Best choice for guaranteed 24/7 uptime using Docker, PM2, or `systemd`. Uses ~40–60 MB RAM. |
| **Shared Node.js Hosting (cPanel / DirectAdmin / CloudLinux Passenger)** | **Yes (With Caveats)** | Works using `app.js` + built-in `/health` HTTP server. However, many shared Node.js hosts put idle apps to sleep after 5–15 minutes without HTTP requests—an external uptime monitor pinging `/health` every few minutes may be needed, and aggressive host process killers can still recycle workers. |
| **Shared PHP Hosting (e.g. Hostinger Shared PHP / hPanel)** | **No** | PHP shared hosting executes short-lived HTTP requests and does not support persistent Node.js/MTProto background connections. |
| **GitHub Alone (Pages / Actions)** | **No** | GitHub hosts source code only. GitHub Pages is for static sites, and GitHub Actions has hard job timeouts and is not designed for 24/7 daemons. |

---

## Quick Start (Local Installation)

### Prerequisites
- **Node.js 20.0.0+** (`node -v`)
- Telegram API credentials (`TG_API_ID` and `TG_API_HASH`)

### Option A: Clone and Run Locally

```bash
git clone https://github.com/NexoraAgency-EG/tg-online-notifier.git
cd tg-online-notifier
npm install
npm run build
```

Run the interactive setup wizard to generate `.env` and `TG_SESSION_STRING`:

```bash
npm run init
```

Verify your credentials, target visibility, and send a test alert:

```bash
npm run doctor:test
```

Start the monitor:

```bash
npm start
```

### Option B: Install as a Global CLI Tool

```bash
git clone https://github.com/NexoraAgency-EG/tg-online-notifier.git
cd tg-online-notifier
npm install
npm run build
npm install -g .
```

Now you can run `tg-online-notifier` from any directory:

```bash
tg-online-notifier init
tg-online-notifier doctor --send-test
tg-online-notifier start
```

*(Once published to npm, users can also run `npx tg-online-notifier init` or `npm install -g tg-online-notifier` directly.)*

### Option C: One-Click Launchers (`start.bat` / `setup.bat` / `start.sh`)

- **Windows:**
  - Double-click [`setup.bat`](setup.bat) to run the setup wizard + diagnostics check.
  - Double-click [`start.bat`](start.bat) (or create a Desktop shortcut to it) to install, build, and start monitoring automatically.
  - **Auto-start with Windows:** Press `Win + R`, run `shell:startup`, and place a shortcut to `start.bat` inside that folder.
- **Linux / macOS:**
  - Run `chmod +x start.sh && ./start.sh`.

---

## Getting Your Credentials

1. **Telegram API ID & Hash:**
   - Visit [my.telegram.org](https://my.telegram.org) and log in with your phone number.
   - Open **API development tools** and create an application (any app title/short name).
   - Copy your `api_id` (`TG_API_ID`) and `api_hash` (`TG_API_HASH`).
2. **Notification Bot *(Optional, Recommended)*:**
   - Message [@BotFather](https://t.me/BotFather) -> `/newbot` -> copy the token (`BOT_TOKEN`).
   - **Important:** Open your new bot in Telegram and click **Start** (`/start`), otherwise Telegram will reject messages sent to you by the bot.
   - Message [@userinfobot](https://t.me/userinfobot) to get your numeric ID (`NOTIFY_CHAT_ID`).
3. **Session String (`TG_SESSION_STRING`):**
   - Generate it once on your local machine (never on an untrusted machine):
     ```bash
     npm run generate-session
     ```

---

## Deployment Guides

### Option 1: Node.js Shared Hosting (cPanel / DirectAdmin / Passenger)

Because shared Node.js hosting runs applications through a web application server (like Phusion Passenger) and requires a startup `.js` file plus an open HTTP port, this repository includes **`app.js`** and a built-in **`/health`** server.

1. **Build the upload zip locally** (shared hosts often restrict build memory):
   ```bash
   npm install
   npm run generate-session
   npm run bundle:hosting
   ```
   This creates `release/tg-online-notifier-hosting.zip` containing `dist/`, `app.js`, `package.json`, `package-lock.json`, and `.env.example`.
2. **Upload & extract** the zip to your hosting app directory (and create your `.env` with `TG_API_ID`, `TG_API_HASH`, `TG_SESSION_STRING`, `TARGET_USERS`, `DASHBOARD_TOKEN`, etc.).
3. **Configure in your Hosting Panel (Setup Node.js App):**
   - **Node.js version:** `20.x` or `22.x`
   - **Application mode:** `Production`
   - **Application startup file:** `app.js`
   - Click **Run NPM Install** (or `npm ci --omit=dev` via SSH).
   - Click **Start App** and test `https://your-domain.com/health`.
4. **Prevent Sleep *(If your shared host idles apps)*:**
   - Set up a free uptime monitor (e.g., UptimeRobot) to `GET https://your-domain.com/health` every 5 minutes. Note that if your hosting provider strictly terminates long-lived background sockets, a VPS is required.

---

### Option 2: Docker & Docker Compose

```bash
git clone https://github.com/NexoraAgency-EG/tg-online-notifier.git
cd tg-online-notifier
cp .env.example .env
# Edit .env with your credentials and TG_SESSION_STRING

docker compose up -d --build
docker compose logs -f
```

Or pull the pre-built image from GitHub Container Registry (GHCR):

```bash
docker run -d --name tg-online-notifier --restart unless-stopped \
  --env-file .env -p 3000:3000 \
  ghcr.io/nexoraagency-eg/tg-online-notifier:latest
```

---

### Option 3: Linux VPS with PM2 or `systemd`

#### With PM2
```bash
git clone https://github.com/NexoraAgency-EG/tg-online-notifier.git
cd tg-online-notifier
npm ci
npm run build
cp .env.example .env
nano .env

npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

#### With `systemd`
```bash
sudo git clone https://github.com/NexoraAgency-EG/tg-online-notifier.git /opt/tg-online-notifier
cd /opt/tg-online-notifier
npm ci && npm run build
cp .env.example .env && nano .env

# Review User= in deploy/tg-online-notifier.service if needed
sudo cp deploy/tg-online-notifier.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now tg-online-notifier
sudo journalctl -u tg-online-notifier -f
```

---

## Configuration Reference

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `TG_API_ID` | Yes | — | Telegram App ID from `my.telegram.org` |
| `TG_API_HASH` | Yes | — | Telegram App Hash from `my.telegram.org` |
| `TG_SESSION_STRING` | Yes* | — | StringSession generated via `npm run generate-session` (*not required during `init`/`session`) |
| `TARGET_USERS` | Yes | — | Comma-separated `@username`, `+phone`, or numeric user IDs |
| `BOT_TOKEN` | No | Empty | `@BotFather` bot token for alerts (uses Saved Messages if omitted) |
| `NOTIFY_CHAT_ID` | No | Empty | Target chat ID for Bot API alerts (required if `BOT_TOKEN` is set) |
| `ENABLE_BOT_COMMANDS` | No | `true` | Enable interactive bot commands (`/list`, `/add`, `/remove`, `/pause`, `/summary`) |
| `WEBHOOK_URL` | No | Empty | Secondary webhook URL (Discord, Slack, n8n, or generic JSON POST) |
| `NOTIFY_OFFLINE` | No | `false` | Send an offline alert with online duration when target goes offline |
| `NOTIFY_ON_STARTUP` | No | `true` | Send startup summary message when connected |
| `NOTIFY_ONCE_PER_DAY` | No | `false` | Alert only once per local calendar day per user |
| `MUTUAL_ONLINE_ALERT` | No | `false` | Alert when 2 or more tracked users are online simultaneously |
| `COOLDOWN_SECONDS` | No | `60` | Minimum seconds between repeated online alerts for the same user |
| `LOCALE` | No | `en` | Notification language (`en` or `ar`) |
| `TIMEZONE` | No | `UTC` | IANA timezone (`Africa/Cairo`) or offset (`UTC+2`) |
| `QUIET_HOURS` | No | Empty | Quiet hours window in `HH:MM-HH:MM` (e.g. `01:00-08:00`) |
| `QUIET_HOURS_MODE` | No | `silent` | `silent` (no notification sound) or `mute` (suppress alerts) |
| `ENABLE_DAILY_SUMMARY` | No | `false` | Send a daily summary of sessions and total online duration |
| `DAILY_SUMMARY_TIME` | No | `23:55` | Local time (`HH:MM`) to send the daily summary |
| `HISTORY_FILE` | No | `data/history.json` | Path for local daily presence history JSON |
| `LOG_LEVEL` | No | `INFO` | `DEBUG`, `INFO`, `WARN`, `ERROR` |
| `ENABLE_HEALTH_SERVER` | No | `true` if `PORT` set | Enable HTTP `/health` and Web Dashboard server |
| `ENABLE_DASHBOARD` | No | `true` | Serve the Web Dashboard UI at `/` and `/api/*` endpoints |
| `DASHBOARD_TOKEN` | No | Empty | Secret token to protect `/` & `/api/*` when exposed publicly |
| `PORT` | No | `3000` | Port for HTTP server |
| `HOST` | No | `0.0.0.0` | Bind address for HTTP server |

### Interactive Bot Commands (When `BOT_TOKEN` is Set)

Only messages coming from `NOTIFY_CHAT_ID` are accepted:

| Command | Action |
| --- | --- |
| `/help` | List all available commands |
| `/list` or `/status` | Show tracked targets and their current status |
| `/add <target>` | Add a new `@username`, `+phone`, or numeric ID and save to `.env` |
| `/remove <target>` | Remove a tracked user and update `.env` |
| `/pause` / `/resume` | Temporarily pause or resume presence notifications |
| `/summary` | Send today's presence summary immediately |

---

## Troubleshooting

- **Warning: `Exact online status for ... is currently hidden (UserStatusRecently)`**
  - Either the target user's **Last Seen & Online** privacy hides it from your account, **or** the monitoring account itself has **Last Seen** hidden (Telegram reciprocity rule).
- **`Telegram Bot API HTTP 403: Forbidden: bot can't initiate conversation with a user`**
  - Open your notification bot in Telegram and press **Start** (`/start`) first.
- **`Cannot find any entity corresponding to ...`**
  - The monitoring account hasn't interacted with that numeric ID or phone number yet. Try using their `@username`, adding them to contacts, or sharing a group with them.
- **Process stops after inactivity on shared Node.js hosting**
  - Shared hosting workers can be recycled by Passenger/CloudLinux when idle. Pinging `/health` helps on some hosts, while a VPS (PM2 / Docker / `systemd`) guarantees continuous 24/7 execution.

---

## Development & Testing

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Builds project and runs Node built-in test suite
npm run build       # Compiles TypeScript into dist/
npm run doctor         # Validates .env, Telegram session, and target visibility
npm run export-csv     # Exports local presence history CSV to stdout
npm run bundle:hosting # Packages release/tg-online-notifier-hosting.zip for shared hosting
npm run dev            # Watch mode compilation
```

### Project Structure

```text
├── src/
│   ├── botCommands.ts      # Interactive Bot API command handler
│   ├── cli.ts              # CLI commands: start, init, doctor, session, export-csv
│   ├── config.ts           # .env loading & validation
│   ├── dashboardHtml.ts    # Self-contained Web Dashboard HTML/JS UI
│   ├── doctor.ts           # Pre-flight connection & privacy diagnostics
│   ├── healthServer.ts     # HTTP /health, /api/* & Dashboard server
│   ├── history.ts          # Local JSON history, 24h intervals & CSV export
│   ├── i18n.ts             # English & Arabic notification templates
│   ├── index.ts            # Public library exports
│   ├── logger.ts           # Structured console logger
│   ├── monitor.ts          # Teleproto event-driven presence listener
│   ├── notifier.ts         # Bot API, Saved Messages & Webhook senders
│   ├── quietHours.ts       # Quiet hours window & local time helpers
│   ├── setup.ts            # Interactive setup & session wizard
│   ├── telegramHelpers.ts  # Shared entity/status formatting helpers
│   └── tracker.ts          # Presence state machine & cooldown logic
├── tests/                  # Unit tests (Node built-in test runner)
├── deploy/                 # systemd unit template
├── app.js                  # Shared Node.js hosting startup file
├── start.bat / setup.bat   # Windows one-click launchers
└── start.sh                # Linux/macOS one-click launcher
```

### Publishing Releases (Maintainers)

Tagging a release (e.g. `git tag v1.1.0 && git push origin v1.1.0`) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml) to build, test, and create a GitHub Release automatically—and publish to npm if `NPM_TOKEN` is configured in the repository's GitHub Secrets. Manually:

```bash
npm login
npm publish --access public
```

---

## Authors & Contributors

- **Amr Bedir** — Creator & Maintainer (`amr.bedir.1@gmail.com`)
- **Rimone Naffi** — Co-Author (`rimone.naffi@gmail.com`)

Maintained under [**NexoraAgency-EG**](https://github.com/NexoraAgency-EG). See [CONTRIBUTING.md](CONTRIBUTING.md) to get involved.

## License

Licensed under the [MIT License](LICENSE).
