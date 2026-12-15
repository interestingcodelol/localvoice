import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useTranslation } from "react-i18next";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Mic,
  AudioLines,
  WandSparkles,
  BookOpen,
  ChevronRight,
  Power,
  Captions,
  ShieldCheck,
} from "lucide-react";
import {
  commands,
  type AppSettings,
  type AudioDevice,
  type Notice,
  type Result,
} from "./bindings";
import { noticeDisplay } from "./lib/notices";
import "./i18n";
import "./localvoice.css";
import { Library } from "./Library";
import { ModelRow, ShortcutRow } from "./SettingsParts";

type EditorStatus = { available: boolean; folder: string };

function unwrap<T>(r: Result<T, string>): T {
  if (r.status === "error") throw new Error(r.error);
  return r.data;
}
function Settings() {
  const { t } = useTranslation();
  const tr = (key: string) => t("voice." + key);
  const [library, open] = useState<number>();
  const [config, setConfig] = useState<AppSettings>();
  const [prompt, setPrompt] = useState(false);
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [editor, setEditor] = useState<EditorStatus>();
  const [modeError, setModeError] = useState("");
  const reload = () =>
    commands
      .getAppSettings()
      .then((r) => setConfig(unwrap(r)))
      .catch(() => setError(true));
  useEffect(() => {
    const checkEditor = () =>
      invoke<EditorStatus>("localvoice_editor")
        .then(setEditor)
        .catch(() => setEditor(undefined));
    void checkEditor();
    window.addEventListener("focus", checkEditor);
    const refresh = () => commands.getActiveNotices().then(setNotices);
    const pending = () =>
      invoke<number>("prompt_open").then((id) => {
        if (id) open(id);
      });
    const sub = listen("open-prompts", pending);
    void sub.then(pending);
    const subscriptions = [
      sub,
      listen<boolean>("localvoice-mode", (e) => setPrompt(e.payload)),
      listen("notices-changed", refresh),
    ];
    void refresh();
    const mic = async () => {
      const r = await commands.getAvailableMicrophones();
      if (r.status === "ok") setDevices(r.data.filter((d) => !d.is_default));
    };
    void mic();
    window.addEventListener("focus", mic);
    Promise.all([commands.getAppSettings(), invoke<boolean>("localvoice_mode")])
      .then(([r, mode]) => {
        const s = unwrap(r);
        setConfig(s);
        setWords((s.custom_words ?? []).join(", "));
        setPrompt(mode);
      })
      .catch(() => setError(true));
    return () => {
      window.removeEventListener("focus", mic);
      window.removeEventListener("focus", checkEditor);
      subscriptions.forEach((p) => void p.then((off) => off()));
    };
  }, []);
  async function save(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await action();
      setConfig(unwrap(await commands.getAppSettings()));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const mic = config?.selected_microphone ?? "default";
  const custom = [
    ...new Set(
      words
        .split(/[,\n]/)
        .map((w) => w.trim())
        .filter(Boolean),
    ),
  ];
  const changed = custom.join(", ") !== (config?.custom_words ?? []).join(", ");
  return (
    <main>
      <header>
        <img src="/localvoice.svg" width="35" height="35" alt="" />
        <h1>{tr("name")}</h1>
        {library === undefined && (
          <button className="link" onClick={() => open(0)}>
            <BookOpen size={16} />
            {tr("library")}
          </button>
        )}
        <small>
          <ShieldCheck size={15} />
          {tr("local")}
        </small>
      </header>
      {error && <div role="alert">{tr("error")}</div>}
      {notices.map((n) => (
        <div role="alert" key={n.source}>
          <span>
            <b>{t(noticeDisplay(n.code).title)}</b>
            <br />
            {noticeDisplay(n.code).explanation?.(t) ?? n.detail}
          </span>
          {n.code === "MicPermissionDenied" && (
            <button
              onClick={() => void commands.openMicrophonePrivacySettings()}
            >
              {tr("access")}
            </button>
          )}
          <button onClick={() => void commands.dismissNotice(n.source, n.code)}>
            {tr("dismiss")}
          </button>
        </div>
      ))}
      {library !== undefined ? (
        <Library key={library} open={library} back={() => open(undefined)} />
      ) : (
        config && (
          <>
            {config.selected_model && (
              <ModelRow modelId={config.selected_model} />
            )}
            <ShortcutRow
              binding={config.bindings?.transcribe?.current_binding}
              fallback={config.bindings?.transcribe?.default_binding}
              disabled={busy}
              onChanged={() => void reload()}
            />
            <div className="modes" role="group" aria-label={tr("mode")}>
              {[false, true].map((on) => {
                const Icon = on ? WandSparkles : AudioLines;
                return (
                  <button
                    key={String(on)}
                    aria-pressed={prompt === on}
                    disabled={busy || (on && !prompt && !editor?.available)}
                    onClick={() =>
                      void save(async () => {
                        setModeError("");
                        try {
                          await invoke("set_localvoice_mode", { on });
                          setPrompt(on);
                        } catch (e) {
                          setModeError(String(e));
                        }
                      })
                    }
                  >
                    <Icon size={17} />
                    {tr(on ? "prompt" : "dictate")}
                  </button>
                );
              })}
            </div>
            <p className="description">
              {tr(prompt ? "promptHint" : "dictateHint")}
            </p>
            {editor && !editor.available && !prompt && (
              <p className="description editor-missing">
                {tr("editorMissing")} <code>{editor.folder}</code>
              </p>
            )}
            {modeError === "busy" && <p role="status">{tr("editorBusy")}</p>}
            <section className="options">
              <label>
                <Mic />
                {tr("mic")}
                <select
                  value={mic}
                  disabled={busy}
                  onChange={(e) => {
                    const name = e.currentTarget.value;
                    void save(async () =>
                      unwrap(await commands.setSelectedMicrophone(name)),
                    );
                  }}
                >
                  <option value="default">{tr("default")}</option>
                  {mic !== "default" &&
                    !devices.some((d) => d.name === mic) && (
                      <option value={mic}>{mic}</option>
                    )}
                  {devices.map((d) => (
                    <option key={d.index} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <Captions />
                {tr("preview")}
                <input
                  role="switch"
                  type="checkbox"
                  disabled={busy}
                  checked={config.overlay_style === "live"}
                  onChange={(e) => {
                    const style = e.currentTarget.checked ? "live" : "minimal";
                    void save(async () =>
                      unwrap(await commands.changeOverlayStyleSetting(style)),
                    );
                  }}
                />
              </label>
              <label>
                <Power />
                {tr("startup")}
                <input
                  role="switch"
                  type="checkbox"
                  disabled={busy}
                  checked={!!config.autostart_enabled}
                  onChange={(e) => {
                    const on = e.currentTarget.checked;
                    void save(async () =>
                      unwrap(await commands.changeAutostartSetting(on)),
                    );
                  }}
                />
              </label>
              <details>
                <summary>
                  <BookOpen />
                  {tr("words")}
                  <ChevronRight />
                </summary>
                <div className="words">
                  <p>{tr("wordHint")}</p>
                  <textarea
                    aria-label={tr("words")}
                    rows={2}
                    maxLength={2000}
                    value={words}
                    onChange={(e) => setWords(e.target.value)}
                  />
                  <button
                    disabled={busy || !changed}
                    onClick={() =>
                      void save(async () => {
                        unwrap(await commands.updateCustomWords(custom));
                        setWords(custom.join(", "));
                      })
                    }
                  >
                    {tr("save")}
                  </button>
                </div>
              </details>
            </section>
          </>
        )
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Settings />);
