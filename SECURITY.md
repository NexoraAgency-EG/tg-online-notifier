# Security Policy

## Protecting Your Telegram Credentials

`tg-online-notifier` operates using a Telegram Userbot (`TG_SESSION_STRING`). Anyone who obtains your `TG_SESSION_STRING`, `TG_API_ID`, `TG_API_HASH`, or `BOT_TOKEN` can control your Telegram account or bot.

- **Never** commit `.env` or session files to Git.
- **Never** paste your `TG_SESSION_STRING` into public GitHub issues or pull requests.
- Revoke active sessions immediately via **Telegram -> Settings -> Devices** if you suspect a leak.

## Reporting a Vulnerability

If you discover a security vulnerability in this repository, please **do not** open a public issue. Instead, report it privately to the maintainers:

- `amr.bedir.1@gmail.com`
- `rimone.naffi@gmail.com`

Include steps to reproduce and any relevant logs (with all secrets redacted).
