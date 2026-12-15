// End-to-end UI check for LocalVoice's settings window, prompt library and
// overlay, against the production frontend bundle (`bun run build` first)
// with a simulated Tauri backend. Nothing here talks to a real backend,
// microphone, clipboard of another app, or network.
//
//   node scripts/check-ui.mjs [screenshot-dir]
//
// PLAYWRIGHT_CHROMIUM may point at a Chromium/headless-shell executable;
// otherwise Playwright's own browser is used (`npx playwright install chromium`).
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";

const shots = path.resolve(process.argv[2] ?? "ui-screenshots");
mkdirSync(shots, { recursive: true });
const dist = path.resolve("dist");
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});
let checks = 0;
const ok = (label) => {
  checks++;
  console.log("ok -", label);
};

/** Installs the simulated backend. `opts` picks the starting state. */
function backend(opts) {
  const ev = {};
  let n = 0;
  const f = {};
  const calls = [];
  const cfg = {
    app_language: "en",
    theme: "dark",
    overlay_position: "bottom",
    overlay_style: "live",
    autostart_enabled: true,
    custom_words: [],
    keyboard_implementation: "handy_keys",
    selected_model: "example/model.gguf",
    selected_microphone: null,
    bindings: {
      transcribe: {
        id: "transcribe",
        name: "Transcribe",
        description: "",
        default_binding: "ctrl_left+`",
        current_binding: "ctrl_left+`",
      },
    },
  };
  let recent = [
    [
      7,
      "Um please make the onboarding clearer for new users.",
      "Please make the onboarding clearer for new users.",
    ],
    [6, "Test", "A".repeat(5000)],
  ];
  let saved = [];
  let prompt = false;
  let model = {
    id: "example/model.gguf",
    name: "Example",
    size_mb: 731,
    is_downloaded: opts.modelDownloaded,
    is_downloading: false,
  };
  window.__OPTS__ = opts;
  window.__CALLS__ = calls;
  window.config = cfg;
  window.__TAURI_OS_PLUGIN_INTERNALS__ = {
    platform: "windows",
    os_type: "windows",
    family: "windows",
    version: "10.0.26100",
    arch: "x86_64",
    exe_extension: "exe",
    eol: "\r\n",
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
    unregisterListener(event, id) {
      ev[event] = (ev[event] ?? []).filter((h) => h !== f[id]);
    },
  };
  window.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: { label: opts.label },
      currentWebview: { label: opts.label },
    },
    transformCallback(fn) {
      f[++n] = fn;
      return n;
    },
    unregisterCallback() {},
    async invoke(cmd, a) {
      calls.push(cmd);
      switch (cmd) {
        case "plugin:event|listen":
          (ev[a.event] ??= []).push(f[a.handler]);
          return a.handler;
        case "plugin:event|unlisten":
          return null;
        case "prompt_open":
          return opts.open ?? 0;
        case "prompt_list":
          return saved;
        case "prompt_recent":
          return recent;
        case "prompt_clear":
          recent = recent.filter((r) => r[0] > a.through);
          return null;
        case "prompt_delete":
          saved = saved.filter((r) => r[0] !== a.id);
          return null;
        case "prompt_save":
          if (saved.some((r) => r[2] === a.body && r[0] !== a.id))
            throw "update";
          saved = [
            [a.id || saved.length + 1, a.title || a.body.slice(0, 80), a.body],
            ...saved.filter((r) => r[0] !== a.id),
          ];
          return a.id || saved.length;
        case "prompt_copy":
          window.copied = a.text;
          return null;
        case "prompt_polish":
          if (opts.polishFails) throw "unchanged";
          return "Make onboarding clearer for new users.";
        case "get_app_settings":
          return structuredClone(cfg);
        case "get_active_notices":
          return opts.notices ?? [];
        case "dismiss_notice":
          opts.notices = [];
          return null;
        case "get_available_microphones":
          return [
            { index: "0", name: "Default", is_default: true },
            { index: "1", name: "Studio mic", is_default: false },
            {
              index: "2",
              name: "A microphone with a really long device name (USB Audio)",
              is_default: false,
            },
          ];
        case "localvoice_mode":
          return prompt;
        case "localvoice_editor":
          return {
            available: !!opts.editor,
            folder:
              "C:\\Users\\example\\AppData\\Roaming\\local.localvoice.desktop\\editor",
          };
        case "set_localvoice_mode":
          if (a.on && !opts.editor) throw "editor";
          prompt = a.on;
          return null;
        case "set_selected_microphone":
          cfg.selected_microphone = a.deviceName;
          return null;
        case "change_autostart_setting":
          cfg.autostart_enabled = a.enabled;
          return null;
        case "change_overlay_style_setting":
          cfg.overlay_style = a.style;
          return null;
        case "update_custom_words":
          cfg.custom_words = a.words;
          return null;
        case "get_model_info":
          return structuredClone(model);
        case "download_model":
          model.is_downloading = true;
          return null;
        case "cancel_download":
          model.is_downloading = false;
          setTimeout(() =>
            window.sendEvent("model-download-cancelled", model.id),
          );
          return null;
        case "set_active_model":
          return null;
        case "start_handy_keys_recording":
        case "stop_handy_keys_recording":
        case "suspend_all_bindings":
        case "resume_all_bindings":
          return null;
        case "change_binding":
          cfg.bindings.transcribe.current_binding = a.binding;
          return {
            success: true,
            binding: structuredClone(cfg.bindings.transcribe),
            error: null,
          };
        case "reset_binding":
          cfg.bindings.transcribe.current_binding =
            cfg.bindings.transcribe.default_binding;
          return {
            success: true,
            binding: structuredClone(cfg.bindings.transcribe),
            error: null,
          };
        default:
          return null;
      }
    },
  };
  window.__finishDownload = () => {
    model.is_downloading = false;
    model.is_downloaded = true;
  };
  window.sendEvent = (event, payload) =>
    (ev[event] ?? []).forEach((h) => h({ event, payload }));
}

async function open(page, url, opts) {
  await page.route("**/*", (r) => {
    const p = new URL(r.request().url()).pathname;
    return /^\/(assets\/[\w.-]+|src\/overlay\/index.html|index.html|localvoice.svg)$/.test(
      p,
    )
      ? r.fulfill({ path: path.join(dist, p) })
      : r.abort();
  });
  await page.addInitScript(backend, opts);
  await page.goto(url);
}

/** Text clipped by its own box, or the page scrolling sideways. */
async function noOverflow(page, label) {
  const bad = await page.evaluate(() => {
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth)
      out.push(`page ${document.documentElement.scrollWidth}>${innerWidth}`);
    for (const el of document.querySelectorAll(
      "button, label, kbd, strong, h1, small, summary, [role=alert], .model p",
    )) {
      const s = getComputedStyle(el);
      if (s.display === "none" || el.closest(".entry")) continue;
      if (el.scrollWidth > el.clientWidth + 1)
        out.push(
          `${el.tagName}.${el.className} "${el.textContent.slice(0, 30)}"`,
        );
      const r = el.getBoundingClientRect();
      if (r.right > innerWidth + 0.5 || r.left < -0.5)
        out.push(`offscreen ${el.tagName} "${el.textContent.slice(0, 30)}"`);
    }
    return out;
  });
  assert.deepEqual(bad, [], `${label}: overflow`);
}

async function shot(page, name) {
  const dpr = await page.evaluate(() => devicePixelRatio);
  await page.screenshot({ path: path.join(shots, `${name}@${dpr}x.png`) });
}

const errors = [];
async function newPage(viewport, dpr = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.setDefaultTimeout(4000);
  return page;
}

try {
  // ---------------- Overlay ----------------
  for (const dpr of [1, 1.5, 2]) {
    const page = await newPage({ width: 320, height: 40 }, dpr);
    await open(page, "http://127.0.0.1/src/overlay/index.html", {
      label: "recording_overlay",
    });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      sendEvent("show-overlay", "streaming");
      sendEvent("recording-ready", null);
      sendEvent("mic-level", [0.3, 1, 0.6, 0.25, 0.9, 0.4, 0.2, 0.7, 0.5]);
    });
    await page.waitForTimeout(300);
    const strip = page.locator(".voice-strip");
    const geometry = () =>
      strip.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return [r.x, e.offsetWidth, e.offsetHeight];
      });
    const initial = await geometry();
    assert.equal(initial[1], 292);
    assert.equal(initial[2], 36);
    const idle = await page.locator(".voice-preview").textContent();
    assert.equal(idle, "Listening…", "listening label");
    await shot(page, "overlay-listening");
    const cases = {
      short: { committed: "Please keep the original wording.", tentative: "" },
      long: {
        committed: "Please keep the original wording. ".repeat(2000),
        tentative: "how it feels for the user",
      },
      emoji: {
        committed: "😀".repeat(300),
        tentative: "",
      },
      rtl: { committed: "שלום עולם ".repeat(40), tentative: "" },
    };
    for (const [name, payload] of Object.entries(cases)) {
      await page.evaluate((p) => sendEvent("stream-text-event", p), payload);
      await page.waitForTimeout(150);
      const box = await page
        .locator(".voice-preview")
        .evaluate((t) => [
          t.clientHeight,
          t.scrollWidth - t.clientWidth - Math.abs(t.scrollLeft),
          [...t.textContent].length,
          /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(
            t.textContent,
          ),
        ]);
      assert.equal(box[0], 20, `${name}: one line`);
      assert.ok(box[1] <= 1, `${name}: newest words visible`);
      assert.ok(box[2] <= 128, `${name}: preview bounded`);
      assert.equal(box[3], false, `${name}: no broken surrogate`);
      assert.deepEqual(await geometry(), initial, `${name}: fixed size`);
      await shot(page, `overlay-${name}`);
    }
    for (const kind of ["transcribing", "polishing"]) {
      await page.evaluate(
        (kind) => sendEvent("stream-phase-event", { phase: "working", kind }),
        kind,
      );
      await page.waitForTimeout(100);
      assert.deepEqual(await geometry(), initial, `${kind}: fixed size`);
      await shot(page, `overlay-${kind}`);
    }
    // Notices replace the strip in the same 320x40 window.
    for (const code of [
      "PasteSkippedFocusChanged",
      "PasteBlockedElevated",
      "PostProcessFailed",
      "NoModelSelected",
    ]) {
      await page.evaluate((code) => {
        sendEvent("overlay-notice", {
          code,
          level: "warning",
          source: "dictation",
          detail: null,
        });
        sendEvent("show-overlay", "live_notice");
      }, code);
      await page.waitForTimeout(250);
      const fit = await page.locator(".scard").evaluate((e) => {
        const r = e.getBoundingClientRect();
        const label = e.querySelector(".nlabel:not(.nprobe)") ?? e;
        return [
          r.left >= -0.5 && r.right <= innerWidth + 0.5,
          r.top >= -0.5 && r.bottom <= innerHeight + 0.5,
          label.scrollWidth <= label.clientWidth + 1,
          e.textContent,
        ];
      });
      assert.ok(fit[0] && fit[1], `${code}: inside the overlay window`);
      assert.ok(fit[2], `${code}: title not clipped (${fit[3]})`);
      await shot(page, `overlay-notice-${code}`);
    }
    ok(`overlay states at ${dpr}x`);
    await page.close();
  }

  // ---------------- Settings ----------------
  for (const dpr of [1, 1.5, 2]) {
    const page = await newPage({ width: 510, height: 524 }, dpr);
    await open(page, "http://127.0.0.1/index.html", {
      label: "main",
      modelDownloaded: false,
      editor: false,
      notices: [
        {
          code: "MicrophoneSilent",
          level: "error",
          source: "dictation",
          detail: null,
        },
      ],
    });
    await page.getByText("Hold to talk").waitFor();
    await page.getByRole("button", { name: /Download \(731 MB\)/ }).waitFor();
    const keys = await page.locator(".shortcut kbd").allTextContents();
    assert.deepEqual(keys, ["Left Ctrl", "`"], "shortcut from binding");
    assert.ok(
      await page
        .getByRole("button", { name: "Prompt", exact: true })
        .isDisabled(),
      "Prompt disabled without editor",
    );
    await page.getByText(/Prompt mode needs a local editor/).waitFor();
    await page.getByText("Microphone Is Silent", { exact: false }).waitFor();
    await noOverflow(page, "first run");
    await shot(page, "settings-first-run");
    await page.setViewportSize({ width: 434, height: 444 });
    await noOverflow(page, "first run, minimum size");
    await shot(page, "settings-first-run-min");
    await page.setViewportSize({ width: 510, height: 524 });

    // Download flow.
    await page.getByRole("button", { name: /Download/ }).click();
    await page.evaluate(() =>
      sendEvent("model-download-progress", {
        model_id: "example/model.gguf",
        downloaded: 1,
        total: 2,
        percentage: 42.7,
      }),
    );
    await page.getByText("Downloading… 42%").waitFor();
    await noOverflow(page, "downloading");
    await shot(page, "settings-downloading");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: /Download/ }).waitFor();
    await page.getByRole("button", { name: /Download/ }).click();
    await page.evaluate(() =>
      sendEvent("model-download-failed", {
        model_id: "example/model.gguf",
        error: "network",
      }),
    );
    await page.getByText(/Download failed/).waitFor();
    await shot(page, "settings-download-failed");
    await page.getByRole("button", { name: /Download/ }).click();
    await page.evaluate(() => {
      window.__finishDownload();
      sendEvent("model-download-complete", "example/model.gguf");
    });
    await page.locator(".model").waitFor({ state: "detached" });
    assert.ok(
      (await page.evaluate(() => window.__CALLS__)).includes(
        "set_active_model",
      ),
      "downloaded model is loaded",
    );

    // Notice dismissal.
    await page.getByRole("button", { name: "Dismiss" }).click();
    await page.evaluate(() => sendEvent("notices-changed", null));
    await page.locator("[role=alert]").waitFor({ state: "detached" });

    // Shortcut capture.
    await page.getByRole("button", { name: "Change", exact: true }).click();
    await page.getByText("Press the new shortcut…").waitFor();
    await shot(page, "settings-shortcut-capture");
    await page.evaluate(() => {
      const e = (down, key, hotkey) =>
        sendEvent("handy-keys-event", {
          modifiers: ["alt"],
          key,
          is_key_down: down,
          hotkey_string: hotkey,
        });
      e(true, "space", "alt+space");
      e(false, "space", "alt+space");
    });
    await page.getByRole("button", { name: "Reset", exact: true }).waitFor();
    assert.deepEqual(await page.locator(".shortcut kbd").allTextContents(), [
      "Alt",
      "Space",
    ]);
    await shot(page, "settings-shortcut-changed");
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await page
      .getByRole("button", { name: "Reset" })
      .waitFor({ state: "detached" });
    assert.deepEqual(await page.locator(".shortcut kbd").allTextContents(), [
      "Left Ctrl",
      "`",
    ]);

    // Options.
    await page.locator("select").selectOption("Studio mic");
    await page.getByRole("switch").first().uncheck();
    await page.getByRole("switch").last().uncheck();
    await page.locator("summary").click();
    await page.locator("textarea").fill("LocalVoice,\nTauri, LocalVoice ,,");
    await page.getByRole("button", { name: "Save words" }).click();
    await page.waitForTimeout(150);
    const cfg = await page.evaluate(() => window.config);
    assert.equal(cfg.overlay_style, "minimal");
    assert.equal(cfg.autostart_enabled, false);
    assert.equal(cfg.selected_microphone, "Studio mic");
    assert.deepEqual(cfg.custom_words, ["LocalVoice", "Tauri"]);
    assert.equal(
      await page.locator("textarea").inputValue(),
      "LocalVoice, Tauri",
    );
    await page.locator("select").selectOption({ index: 2 });
    await noOverflow(page, "settings, long device name");
    await shot(page, "settings-options");
    await page.setViewportSize({ width: 434, height: 444 });
    await noOverflow(page, "settings, minimum size");
    await shot(page, "settings-options-min");
    ok(`settings window at ${dpr}x`);
    await page.close();
  }

  // Prompt mode with the editor installed, and tray sync.
  {
    // 2x so these double as the README screenshots.
    const page = await newPage({ width: 510, height: 524 }, 2);
    await open(page, "http://127.0.0.1/index.html", {
      label: "main",
      modelDownloaded: true,
      editor: true,
    });
    await page.getByText("Hold to talk").waitFor();
    assert.equal(
      await page.locator(".model").count(),
      0,
      "no model row once downloaded",
    );
    assert.equal(await page.locator(".editor-missing").count(), 0);
    await page.getByRole("button", { name: "Prompt", exact: true }).click();
    await page.getByText(/Tidy my/).waitFor();
    await shot(page, "settings-prompt-mode");
    await page.evaluate(() => sendEvent("localvoice-mode", false));
    await page.getByText("Paste my words as I speak them.").waitFor();
    ok("prompt mode toggle and tray sync");

    // ---------------- Prompt library ----------------
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Prompts");
    await page.locator("article").first().waitFor();
    await noOverflow(page, "recent");
    await shot(page, "library-recent");
    await page
      .getByRole("button", { name: "Make prompt", exact: true })
      .first()
      .click();
    await click("Result");
    await click("Original");
    await click("Make prompt");
    await click("Result");
    await click("Suggestion");
    await shot(page, "library-edit");
    await page.getByPlaceholder("Name (optional)").fill("Onboarding goal");
    await click("Save");
    await page.getByText("Onboarding goal").waitFor();
    await shot(page, "library-saved");
    await click("Recent");
    await click("Clear recent");
    await shot(page, "library-clear-confirm");
    await click("Confirm clear");
    await page.getByText(/Your last 10/).waitFor();
    await shot(page, "library-recent-empty");
    await click("Saved");
    await page.getByPlaceholder("Search prompts").fill("onboarding");
    assert.equal(await page.locator("article").count(), 1, "search finds it");
    await page.getByPlaceholder("Search prompts").fill("nothing like this");
    assert.equal(await page.locator("article").count(), 0, "search excludes");
    await page.getByPlaceholder("Search prompts").fill("Onboarding");
    await page.locator("article button").last().click();
    assert.equal(
      await page.evaluate(() => window.copied),
      "Make onboarding clearer for new users.",
    );
    await page.locator(".entry").first().click();
    await click("Delete");
    await click("Confirm delete");
    await page.getByText(/Save a recent/).waitFor();
    await shot(page, "library-saved-empty");
    // New prompt from pasted text, then a failing polish keeps the text.
    await click("New prompt");
    await page.getByLabel("Prompt text").fill("x".repeat(3000));
    await noOverflow(page, "long draft");
    await shot(page, "library-new-long");
    await click("Save");
    await page.locator("article").first().waitFor();
    await page.setViewportSize({ width: 434, height: 444 });
    await noOverflow(page, "library at minimum size");
    await shot(page, "library-min");
    ok("library: recent, compare, save, clear, search, copy, delete, new");
    await page.close();
  }

  // Library edge cases: no last result, polish refused, duplicate save.
  {
    const page = await newPage({ width: 510, height: 524 });
    await open(page, "http://127.0.0.1/index.html", {
      label: "main",
      modelDownloaded: true,
      editor: true,
      open: -1,
      polishFails: true,
    });
    await page.getByText("No recent result to save.").waitFor();
    await shot(page, "library-no-last");
    await page
      .getByRole("button", { name: "Make prompt", exact: true })
      .first()
      .click();
    await page.getByText(/No safe rewrite available/).waitFor();
    assert.equal(
      await page.getByLabel("Prompt text").inputValue(),
      "Please make the onboarding clearer for new users.",
      "text kept when polish is refused",
    );
    await shot(page, "library-polish-refused");
    ok("library: no last result, refused rewrite keeps text");
    await page.close();
  }

  // The clipboard paths a pasted transcript takes in a browser-based editor.
  {
    const page = await newPage({ width: 400, height: 200 });
    const synthetic =
      "Keep all 3 options. Don\u2019t change the score.\nLine two 😀";
    await page
      .context()
      .grantPermissions(["clipboard-write", "clipboard-read"]);
    // The async clipboard needs a secure origin; 127.0.0.1 counts as one.
    await page.route("**/*", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<input/><textarea></textarea><div contenteditable="true"></div>',
      }),
    );
    await page.goto("http://127.0.0.1/paste");
    await page.evaluate(
      (text) => navigator.clipboard.writeText(text),
      synthetic,
    );
    for (const sel of ["textarea", "[contenteditable]"]) {
      const el = page.locator(sel);
      await el.focus();
      await el.press("Control+v");
      assert.equal(
        (await el.evaluate((e) => e.value ?? e.innerText)).replace(/\r/g, ""),
        synthetic,
      );
    }
    const input = page.locator("input");
    await input.focus();
    await input.press("Control+v");
    // Single-line inputs turn the newline into a space; the words all arrive.
    assert.equal(await input.inputValue(), synthetic.replace("\n", " "));
    ok("paste into input, textarea and contenteditable");
    await page.close();
  }

  const relevant = errors.filter((e) => !/Failed to load resource/.test(e));
  assert.deepEqual(relevant, [], "no page errors");
  console.log(`\n${checks} UI check groups passed. Screenshots: ${shots}`);
} finally {
  await browser.close();
}
