import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ArrowLeft, Plus, WandSparkles, Copy, Bookmark } from "lucide-react";

type Entry = [number, string, string];
export function Library({ open, back }: { open: number; back: () => void }) {
  const { t } = useTranslation();
  const tr = (key: string) => t("voice." + key);
  const [saved, setSaved] = useState(open > 0);
  const [recent, setRecent] = useState<Entry[]>([]);
  const [items, setItems] = useState<Entry[]>([]);
  const [search, query] = useState("");
  const [edit, setEdit] = useState<Entry>();
  const [title, name] = useState("");
  const [text, write] = useState("");
  const [suggestion, suggest] = useState("");
  const [notice, msg] = useState(open < 0 ? "noLast" : "");
  const [confirm, ask] = useState("");
  const [working, wait] = useState(false);
  const [copied, mark] = useState<number>();
  function select(e?: Entry, tab = saved) {
    setEdit(e);
    name(tab && e ? e[1] : "");
    write(e?.[2] ?? "");
    suggest("");
    ask("");
    msg("");
    mark(undefined);
  }
  async function run(task: () => Promise<void>, failure = "storage") {
    wait(true);
    msg("");
    ask("");
    mark(undefined);
    try {
      await task();
    } catch {
      msg(failure);
    } finally {
      wait(false);
    }
  }
  const refresh = () => invoke<Entry[]>("prompt_recent").then(setRecent);
  const reload = () => invoke<Entry[]>("prompt_list").then(setItems);
  useEffect(() => {
    const sub = listen("recent-changed", () => {
      void refresh().catch(() => msg("storage"));
    });
    void Promise.all([
      refresh(),
      invoke<Entry[]>("prompt_list").then((rows) => {
        setItems(rows);
        if (open > 0)
          select(
            rows.find((r) => r[0] === open),
            true,
          );
      }),
    ]).catch(() => msg("storage"));
    return () => {
      void sub.then((off) => off());
    };
  }, []);
  function save(body: string, id: number | null, label: string) {
    return run(async () => {
      await invoke("prompt_save", { id, title: label, body });
      await reload();
      select();
      query("");
      setSaved(true);
    });
  }
  function polish(body: string) {
    void run(async () => {
      const out = await invoke<string>("prompt_polish", { body });
      suggest(out);
      write(out);
    }, "unchanged");
  }
  function copy(body: string, id: number) {
    void run(async () => {
      await invoke("prompt_copy", { text: body });
      mark(id);
      window.setTimeout(() => mark(undefined), 1500);
    });
  }
  const rows = saved ? items : recent;
  const results = rows.filter((r) =>
    r.slice(1).join(" ").toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <fieldset className="library" disabled={working}>
      <div className="tools">
        <button onClick={() => (edit ? select() : back())}>
          <ArrowLeft size={16} />
          {tr(edit ? "cancel" : "back")}
        </button>
        {!edit && (
          <button
            onClick={() => {
              setSaved(true);
              select([0, "", ""], true);
            }}
          >
            <Plus size={16} />
            {tr("new")}
          </button>
        )}
      </div>
      {notice && <p role="status">{tr(notice)}</p>}
      {edit ? (
        <div className="draft">
          <input
            aria-label={tr("title")}
            placeholder={tr("title")}
            value={title}
            maxLength={80}
            onChange={(e) => name(e.target.value)}
          />
          <textarea
            aria-label={tr("body")}
            rows={8}
            value={text}
            onChange={(e) => {
              write(e.target.value);
              ask("");
              mark(undefined);
            }}
          />
          <div className="tools">
            {!saved && edit[1] !== edit[2] && (
              <button onClick={() => write(edit[1])}>{tr("original")}</button>
            )}
            {edit[2] && text !== edit[2] && (
              <button onClick={() => write(edit[2])}>{tr("result")}</button>
            )}
            {suggestion && text !== suggestion && (
              <button onClick={() => write(suggestion)}>
                {tr("suggestion")}
              </button>
            )}
          </div>
          <div className="tools">
            <button disabled={!text.trim()} onClick={() => polish(text)}>
              <WandSparkles size={15} />
              {tr(working ? "working" : "polish")}
            </button>
            <button disabled={!text.trim()} onClick={() => copy(text, edit[0])}>
              {tr(copied === edit[0] ? "copied" : "copy")}
            </button>
            <button
              className="primary"
              disabled={!text.trim()}
              onClick={() =>
                void save(text, saved && edit[0] ? edit[0] : null, title)
              }
            >
              {tr(saved && edit[0] ? "update" : "savePrompt")}
            </button>
          </div>
          {saved && !!edit[0] && (
            <button
              onClick={() =>
                confirm === "delete"
                  ? void run(async () => {
                      await invoke("prompt_delete", { id: edit[0] });
                      await reload();
                      select();
                    })
                  : ask("delete")
              }
            >
              {tr(confirm === "delete" ? "confirm" : "delete")}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="modes">
            {[false, true].map((tab) => (
              <button
                key={String(tab)}
                aria-pressed={tab === saved}
                onClick={() => {
                  setSaved(tab);
                  select();
                  query("");
                }}
              >
                {tr(tab ? "saved" : "recent")}
              </button>
            ))}
          </div>
          {saved && !!items.length && (
            <input
              type="search"
              aria-label={tr("find")}
              placeholder={tr("find")}
              value={search}
              onChange={(e) => query(e.target.value)}
            />
          )}
          {!saved && !!recent.length && (
            <div className="tools">
              <p>{tr("recentHint")}</p>
              <button
                onClick={() =>
                  confirm === "clear"
                    ? void run(async () => {
                        await invoke("prompt_clear", { through: recent[0][0] });
                        await refresh();
                      })
                    : ask("clear")
                }
              >
                {tr(confirm === "clear" ? "clearConfirm" : "clear")}
              </button>
            </div>
          )}
          {!rows.length && (
            <p className="description">
              {tr(saved ? "emptySaved" : "emptyRecent")}
            </p>
          )}
          {results.map((r) => (
            <article key={r[0]}>
              <button
                className="entry"
                title={tr("edit")}
                onClick={() => select(r)}
              >
                {saved && <strong>{r[1]}</strong>}
                <span>{r[2]}</span>
              </button>
              {!saved && (
                <button
                  title={tr("polish")}
                  aria-label={tr("polish")}
                  onClick={() => {
                    select(r);
                    polish(r[2]);
                  }}
                >
                  <WandSparkles size={16} />
                </button>
              )}
              <button title={tr("copy")} onClick={() => copy(r[2], r[0])}>
                {copied === r[0] ? (
                  tr("copied")
                ) : (
                  <Copy size={16} aria-label={tr("copy")} />
                )}
              </button>
              {!saved && (
                <button
                  title={tr("savePrompt")}
                  onClick={() => void save(r[2], null, "")}
                >
                  <Bookmark size={16} aria-label={tr("savePrompt")} />
                </button>
              )}
            </article>
          ))}
        </>
      )}
    </fieldset>
  );
}
