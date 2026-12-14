# Contributing to tg-online-notifier

Thank you for your interest in improving `tg-online-notifier`! Contributions, bug reports, and documentation improvements are welcome.

## Development Setup

1. Fork the repository and clone your fork:
   ```bash
   git clone https://github.com/NexoraAgency-EG/tg-online-notifier.git
   cd tg-online-notifier
   ```
2. Install dependencies (Node.js 20+ required):
   ```bash
   npm install
   ```
3. Run typecheck and tests:
   ```bash
   npm run typecheck
   npm test
   ```

## Guidelines

- **Keep it event-driven:** Do not add aggressive polling loops (`getFullUser` timers) that could trigger Telegram FloodWait or account bans.
- **Respect privacy & Telegram ToS:** Never add features intended to bypass Telegram's privacy settings.
- **Add tests:** Pure logic belongs in `src/tracker.ts` or `src/config.ts` with corresponding tests in `tests/`.
- **Clean commits:** Use clear commit messages describing the *why* and *what*.

## Pull Request Checklist

- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm test` passes
- [ ] `.env`, session strings, and personal tokens are **not** included
- [ ] Documentation (`README.md`, `.env.example`) is updated if behavior or env vars changed
