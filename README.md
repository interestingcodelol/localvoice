# LocalVoice

**Push-to-talk dictation for Windows that runs entirely on your PC.** Hold a shortcut, speak, release, and your words are pasted into the app you were using. No account, no cloud, no telemetry.

LocalVoice is a fork of [Handy](https://github.com/cjpais/Handy) v0.10.3 by CJ Pais. Handy does the hard parts: the speech engine, model management, audio capture, voice activity detection and pasting. LocalVoice reshapes it into a small, quiet tool for one platform and adds an optional local "Prompt" mode. All credit for the foundation goes to the Handy project; please support it.

## What LocalVoice changes

| Area             | Handy v0.10.3                     | LocalVoice                                                                                                                  |
| ---------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Default shortcut | Ctrl+Space, hold or toggle        | Left Ctrl + `` ` ``, hold to talk, Esc cancels                                                                              |
| Settings         | Full settings app with onboarding | One compact window: speech model, shortcut, mode, microphone, live words, start with Windows, custom words, prompt library  |
| Overlay          | Recording indicator               | Fixed-width dark pill that previews the latest live words while you speak                                                   |
| Prompt mode      | (none)                            | Optional: a local LLM tidies dictation into a clear instruction before it is pasted, with safety checks (below)             |
| Prompt library   | (none)                            | Recent (last 10 results) and Saved prompts, searchable, editable, copyable                                                  |
| Paste safety     | Pastes into whatever is focused   | If the focused window changed while you were speaking, the paste is skipped, you get a notice, and the text stays in Recent |
| GPU use          | Always as configured              | Yields the GPU between dictations when an NVIDIA GPU is under load or a fullscreen app is running; speech falls back to CPU |
| Custom words     | Fuzzy correction                  | Same, plus exact re-spelling of distinctive words (`LocalVoice`, `iOS`, `C++`) when the model was vocabulary-prompted       |
| Updates          | Built-in updater                  | Removed. LocalVoice never contacts an update server                                                                         |

## Privacy

- Audio is processed in memory and never written to disk (recording history is off).
- Nothing is sent over the network except **model downloads** you start from settings (from Hugging Face).
- Prompt mode talks to a `llama-server` process LocalVoice starts on `127.0.0.1` with a random port and a random API key. It is stopped after about 90 seconds idle and is killed with LocalVoice.
- **Recent and Saved prompts are stored unencrypted** in `%APPDATA%\local.localvoice.desktop\prompts.db`, readable by anything running as your Windows user. Recent keeps the last 10 results; "Clear recent" removes them (SQLite `secure_delete` is on). Your clipboard and Windows clipboard history are separate from this and may keep pasted text.
- Settings and models live in the same folder, logs in `%LOCALAPPDATA%\local.localvoice.desktop\logs`. Logs record timings and errors, not transcripts. A file named `portable` (containing `Handy Portable Mode`) next to the exe keeps everything in a `Data` folder beside it instead.

## Requirements

- Windows 10 or 11, x64.
- About 1 GB of disk for the default speech model (Parakeet Unified English 0.6B, Q8_0 GGUF, 731 MB).
- Any GPU with Vulkan support is used automatically; without one, speech runs on the CPU (slower, still real-time on modern CPUs).
- Prompt mode only: a `llama-server` build from [llama.cpp](https://github.com/ggml-org/llama.cpp) and an instruction-tuned GGUF model (a 4B model such as Qwen3.5 4B Q4_K_M works well). Roughly 3 GB of VRAM while it runs.

macOS and Linux still compile from the Handy code base but are **untested** with LocalVoice's changes; the focus check before paste is Windows-only.

## Install

There are no prebuilt releases yet. Build from source:

1. Install the prerequisites in [BUILD.md](BUILD.md) (Rust, Bun, CMake, Visual Studio C++ build tools, the Vulkan SDK).
2. Build:

   ```powershell
   bun install --frozen-lockfile
   bun run tauri build
   ```

3. Run the installer from `src-tauri/target/release/bundle/`, or use `src-tauri/target/release/localvoice.exe` directly.

On first start, open settings from the tray icon and click **Download** to fetch the speech model.

### Enabling Prompt mode

Put two files in `%APPDATA%\local.localvoice.desktop\editor\` (settings shows the exact folder):

- `llama-server.exe` (with the DLLs that ship next to it)
- `editor.gguf` (your instruction model, renamed)

Or point `LOCALVOICE_LLAMA_SERVER` and `LOCALVOICE_EDITOR_MODEL` at files elsewhere. Reopen settings; the Prompt switch becomes available. Prompt mode never blocks dictation: if the editor is slow (over 4 seconds), the GPU is busy, the input is very short or very long, or the rewrite fails its checks (it must keep names, numbers, paths, your custom words, questions and negations such as "do not"), your original words are pasted instead. The checks reduce, but cannot rule out, a change of meaning; read important instructions before sending them.

## Using it

- **Hold** Left Ctrl + `` ` `` and speak. **Release** to paste. **Esc** cancels.
- Change the shortcut, microphone and mode in settings, or switch Dictate / Prompt from the tray.
- **Prompts** (top right of settings) opens Recent and Saved. The tray's "Save last prompt" keeps the most recent result.
- **Custom words** teaches the recognizer names and jargon.

## Known limits

- English-only settings window (tray, overlay and notices are translated). Dark theme only.
- GPU pressure detection reads the first NVIDIA GPU through NVML; other vendors are never treated as busy.
- Any fullscreen app (not just games) counts as "busy" and pauses GPU use for speech and Prompt mode.
- The paste focus check compares top-level windows: switching tabs inside the same window is not detected.
- Elevated (administrator) apps cannot receive pastes from a non-elevated LocalVoice; this is a Windows restriction.

## Development

```powershell
bun install --frozen-lockfile
bun run tauri dev            # app with hot reload
bun run lint; bun run build  # frontend checks
bun run check:ui             # UI checks against a mocked backend, screenshots at 1x/1.5x/2x
cd src-tauri; cargo test --lib --features tauri/custom-protocol
```

The headless CLI is useful for testing the speech path without a microphone:

```powershell
localvoice.exe --transcribe-file speech.wav --json [--capture-filter] [--replay-live] [--device-index N]
localvoice.exe --list-devices
```

`--transcribe-file` takes 16 kHz mono 16-bit WAV.

## License

MIT, see [LICENSE](LICENSE). LocalVoice keeps Handy's copyright notice. Speech and editor models are downloaded separately and are covered by their own licenses; check each model card on Hugging Face.
