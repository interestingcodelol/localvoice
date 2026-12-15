# Contributing to LocalVoice

Thanks for helping. LocalVoice is a small fork of [Handy](https://github.com/cjpais/Handy); bugs in the shared engine, model handling or audio capture are often best fixed upstream in Handy, and we pick those fixes up.

## Reporting a bug

Open an issue with:

- LocalVoice version (tray menu or `localvoice.exe --version`), Windows version, CPU and GPU.
- What you did, what you expected, what happened.
- Relevant lines from `%LOCALAPPDATA%\local.localvoice.desktop\logs\localvoice.log`.

Please do **not** attach recordings of your voice or your `prompts.db`; they may contain private text. If a sample helps, make a synthetic one.

Security problems: use GitHub's private vulnerability reporting on this repository instead of a public issue.

## Pull requests

- One fix or feature per pull request, with a short description of why.
- Run before pushing:

  ```powershell
  bun run lint
  bun run build
  bunx prettier --check .
  bun run check:translations
  bun run check:ui
  cd src-tauri; cargo fmt --check; cargo test --lib --features tauri/custom-protocol
  ```

- Add or update tests for behaviour you change. UI changes should keep `scripts/check-ui.mjs` passing at all three pixel densities.
- New user-facing strings go in `src/i18n/locales/en/translation.json`. The settings window (`voice.*` keys) is English-only; tray, overlay and notice strings need a key in every locale (English is an acceptable placeholder).
- Never commit personal data: recordings, transcripts, logs, absolute paths from your machine, or API keys.

By contributing you agree your work is released under the MIT license.
