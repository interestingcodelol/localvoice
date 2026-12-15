# LocalVoice details

## What LocalVoice changes from Handy v0.10.3

| Area           | Handy v0.10.3                    | LocalVoice                                                                                                         |
| -------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Shortcut       | Ctrl+Space, hold or toggle       | Left Ctrl + `` ` ``, hold to talk, Esc cancels                                                                     |
| Settings       | Full settings app and onboarding | One compact window: speech model, shortcut, mode, microphone, live words, start with Windows, custom words         |
| Overlay        | Recording indicator              | Fixed-width pill that previews the latest words while you speak                                                    |
| Prompt mode    | (none)                           | Optional local LLM that tidies dictation into a clear instruction, with safety checks                              |
| Prompt library | (none)                           | Last 10 results plus saved prompts: search, edit, copy                                                             |
| Paste safety   | Pastes into whatever is focused  | If the focused window changed while you spoke, the paste is skipped, a notice appears and the text stays in Recent |
| GPU use        | As configured                    | Steps off the GPU between dictations while an NVIDIA GPU is busy or a fullscreen app runs                          |
| Custom words   | Fuzzy correction                 | Also restores the exact spelling of distinctive words (`LocalVoice`, `iOS`, `C++`)                                 |
| Updates        | Built-in updater                 | Removed; LocalVoice never contacts an update server                                                                |

## Privacy

- Audio is processed in memory and never written to disk (recording history is off).
- The only network traffic is model downloads you start, from Hugging Face.
- Prompt mode runs `llama-server` on `127.0.0.1` with a random port and API key. It stops after about 90 seconds idle and exits with LocalVoice.
- Recent (last 10 results) and Saved prompts are stored **unencrypted** in `%APPDATA%\local.localvoice.desktop\prompts.db`, readable by anything running as your Windows user. "Clear recent" removes them (SQLite `secure_delete` is on). The Windows clipboard and its history are separate and may keep pasted text.
- Settings and models live in the same folder; logs in `%LOCALAPPDATA%\local.localvoice.desktop\logs`. Logs hold timings and errors, not transcripts.
- Portable mode: a file named `portable` containing `Handy Portable Mode` next to the exe keeps all data in a `Data` folder beside it.

## Prompt mode

Put two files in `%APPDATA%\local.localvoice.desktop\editor\` (settings shows the exact folder), then reopen settings:

- `llama-server.exe` from [llama.cpp](https://github.com/ggml-org/llama.cpp), with the DLLs that ship next to it
- `editor.gguf`: an instruction-tuned model, renamed (a 4B model such as Qwen3.5 4B Q4_K_M works well, about 3 GB of VRAM)

Or set `LOCALVOICE_LLAMA_SERVER` and `LOCALVOICE_EDITOR_MODEL` to files elsewhere.

Prompt mode never blocks dictation. Your own words are pasted instead when the editor takes over 4 seconds, the GPU is busy, the input is very short or very long, or the rewrite fails its checks. The rewrite must keep names, numbers, paths, your custom words, questions and negations such as "do not". The checks reduce the risk of a changed meaning but can't rule it out, so read important instructions before sending them.

## Known limits

- The settings window is English-only and dark-only (tray, overlay and notices are translated).
- GPU load is read from the first NVIDIA GPU through NVML; other GPUs are never treated as busy.
- Any fullscreen app, not only games, counts as busy.
- The paste check compares top-level windows, so switching tabs inside one window isn't detected.
- Elevated (administrator) apps can't receive pastes from a non-elevated LocalVoice; this is a Windows rule.
- macOS and Linux still build from the Handy code but are untested with LocalVoice's changes.

## Command line

Headless speech checks without a microphone:

```powershell
localvoice.exe --transcribe-file speech.wav --json [--capture-filter] [--replay-live] [--device-index N]
localvoice.exe --list-devices
```

`--transcribe-file` takes 16 kHz mono 16-bit WAV.
