# LocalVoice

Hold a key, speak, release. Your words are pasted where you were typing, and everything runs on your Windows PC.

<p align="center">
  <img src="docs/images/overlay.png" alt="The overlay showing live words while you speak" width="460">
</p>

<p align="center">
  <img src="docs/images/settings.png" alt="Settings: shortcut, Dictate or Prompt mode, microphone" width="380">
  &nbsp;
  <img src="docs/images/prompts.png" alt="Saved prompts library" width="380">
</p>

## Install

1. **Download** `LocalVoice_*_x64-setup.exe` from [Releases](https://github.com/interestingcodelol/localvoice/releases).
2. **Run it.** The installer isn't code-signed yet, so Windows SmartScreen will warn you: click **More info**, then **Run anyway**. Open LocalVoice from the tray and click **Download** to fetch the speech model (731 MB, once).
3. **Hold Left Ctrl + `` ` ``** and speak. Release to paste. Esc cancels.

Windows 10/11 x64. Uses a Vulkan GPU when there is one, otherwise the CPU.

## Privacy

No account, no telemetry, no update checks. Audio never leaves your PC and isn't saved. The only network traffic is model downloads you start. Recent and saved prompts are kept unencrypted in `%APPDATA%\local.localvoice.desktop\prompts.db`. [More detail](docs/details.md#privacy).

## More

- [Features and how LocalVoice differs from Handy](docs/details.md)
- [Optional Prompt mode with a local LLM](docs/details.md#prompt-mode)
- [Known limits](docs/details.md#known-limits)
- [Testing](docs/testing.md)

<details>
<summary><b>Build from source</b></summary>

Prerequisites (details in [BUILD.md](BUILD.md)): Rust, Bun, CMake, Visual Studio C++ build tools and the Vulkan SDK.

```powershell
git clone https://github.com/interestingcodelol/localvoice.git
cd localvoice
bun install --frozen-lockfile
bun run tauri build
```

The installer lands in `src-tauri\target\release\bundle\nsis\`.

</details>

## Credit and license

LocalVoice is a fork of [Handy](https://github.com/cjpais/Handy) by CJ Pais, which provides the speech engine, model handling, audio capture and pasting. Please support Handy.

MIT, see [LICENSE](LICENSE). Speech and editor models are downloaded separately under their own licenses.
