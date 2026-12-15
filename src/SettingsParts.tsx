import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { listen } from "@tauri-apps/api/event";
import { Download } from "lucide-react";
import { commands, type ModelInfo } from "./bindings";
import { useOsType } from "./hooks/useOsType";
import { useShortcutCapture } from "./hooks/useShortcutCapture";
import { formatKeyCombination } from "./lib/utils/keyboard";

const BINDING = "transcribe";

/** The push-to-talk shortcut as keycaps, with Change and Reset. */
export function ShortcutRow({
  binding,
  fallback,
  disabled,
  onChanged,
}: {
  binding?: string;
  fallback?: string;
  disabled: boolean;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const tr = (key: string) => t("voice." + key);
  const os = useOsType();
  const { capturing, partial, start, cancel } = useShortcutCapture(
    BINDING,
    os,
    { escapeCancels: true, onDone: onChanged },
  );
  const shown = capturing ? partial : binding;
  const keys = shown ? formatKeyCombination(shown, os).split(" + ") : [];
  return (
    <section className="shortcut">
      <div>
        <strong>{tr("hold")}</strong>
        <p>{tr("release")}</p>
      </div>
      <div className="keys" aria-live="polite">
        {capturing && !partial ? (
          <span className="capturing">{tr("pressKeys")}</span>
        ) : (
          keys.map((key, i) => (
            <span key={i} className="keys">
              {i > 0 && <span aria-hidden="true">+</span>}
              <kbd
                className={
                  [capturing && "capturing", [...key].length === 1 && "char"]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
              >
                {key}
              </kbd>
            </span>
          ))
        )}
        {capturing ? (
          <button className="link" onClick={cancel}>
            {tr("cancel")}
          </button>
        ) : (
          <>
            <button
              className="link"
              disabled={disabled}
              onClick={() => void start()}
            >
              {tr("change")}
            </button>
            {fallback && binding !== fallback && (
              <button
                className="link"
                disabled={disabled}
                onClick={() =>
                  void commands.resetBinding(BINDING).then(onChanged)
                }
              >
                {tr("reset")}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

type Download = { percent: number } | "failed" | null;

/**
 * Shown only until the speech model is on disk: LocalVoice never downloads
 * anything without this click.
 */
export function ModelRow({ modelId }: { modelId: string }) {
  const { t } = useTranslation();
  const tr = (key: string, o?: Record<string, unknown>) => t("voice." + key, o);
  const [info, setInfo] = useState<ModelInfo | null>();
  const [download, setDownload] = useState<Download>(null);
  useEffect(() => {
    const load = () =>
      commands
        .getModelInfo(modelId)
        .then((r) => setInfo(r.status === "ok" ? r.data : null))
        .catch(() => setInfo(null));
    void load();
    const subs = [
      listen<{ model_id: string; percentage: number }>(
        "model-download-progress",
        (e) => {
          if (e.payload.model_id === modelId)
            setDownload({ percent: Math.floor(e.payload.percentage) });
        },
      ),
      listen<string>("model-download-complete", (e) => {
        if (e.payload !== modelId) return;
        setDownload(null);
        // Load it now so the first dictation doesn't wait.
        void commands.setActiveModel(modelId).finally(load);
      }),
      listen<string>("model-download-cancelled", (e) => {
        if (e.payload === modelId) setDownload(null);
      }),
      listen<{ model_id: string }>("model-download-failed", (e) => {
        if (e.payload.model_id === modelId) setDownload("failed");
      }),
    ];
    return () => subs.forEach((p) => void p.then((off) => off()));
  }, [modelId]);
  if (!info || (info.is_downloaded && download === null)) return null;
  const active =
    download !== null && download !== "failed"
      ? download
      : info.is_downloading
        ? { percent: 0 }
        : null;
  return (
    <section className="model" role="region" aria-label={tr("model")}>
      <div>
        <strong>{tr("model")}</strong>
        <p>
          {download === "failed"
            ? tr("downloadFailed")
            : active
              ? tr("downloading", { percent: active.percent })
              : tr("modelMissing")}
        </p>
        {active && (
          <progress max={100} value={active.percent} aria-label={tr("model")} />
        )}
      </div>
      {active ? (
        <button onClick={() => void commands.cancelDownload(modelId)}>
          {tr("cancelDownload")}
        </button>
      ) : (
        <button
          className="primary"
          onClick={() => {
            setDownload({ percent: 0 });
            void commands.downloadModel(modelId).then((r) => {
              if (r.status === "error") setDownload("failed");
            });
          }}
        >
          <Download size={16} />
          {tr("download", { size: `${info.size_mb} MB` })}
        </button>
      )}
    </section>
  );
}
