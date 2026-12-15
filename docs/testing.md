# Testing

| Check                 | Command                                                                              | What it covers                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Rust unit tests       | `cd src-tauri; cargo test --lib --features tauri/custom-protocol`                    | Settings, notices, prompt safety checks, custom-word spelling, engine policy (about 360 tests)     |
| Engine worker tests   | see the comment above `mod tests` in `src-tauri/src/engine_supervisor/supervisor.rs` | Real worker and model: crashes, hangs, cancel, GPU to CPU fallback (needs a model and a WAV)       |
| UI checks             | `bun run build; bun run check:ui`                                                    | Overlay, settings and prompt library against a mocked backend at 1x, 1.5x and 2x, with screenshots |
| Frontend              | `bun run lint`, `bunx prettier --check .`, `bun run check:translations`              | Lint, formatting, translation completeness                                                         |
| Speech path, headless | `localvoice.exe --transcribe-file x.wav --json --capture-filter --replay-live`       | Capture filter, live streaming and finalize on a recording, with no microphone                     |

CI runs the Rust unit tests on Windows and the frontend and UI checks on Linux for every push and pull request.

Use synthetic speech for tests, never a recording of a real person.
