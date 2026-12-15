import { writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
// Regenerates the app, tray and overlay icons from one SVG source.
// Intermediate files go to a gitignored folder inside the repo.
const out = resolve("brand-build");
mkdirSync(out, { recursive: true });
for (const state of ["idle", "recording", "transcribing", "warning"]) {
  const bg = state === "recording" ? "#74e4c4" : "#17191f";
  const ink = state === "recording" ? "#102720" : "#74e4c4";
  const heights =
    state === "transcribing" ? [14, 14, 14, 14, 14] : [30, 56, 78, 44, 60];
  const bars = heights
    .map(
      (h, i) =>
        `<rect x="${18 + 20 * i}" y="${(128 - h) / 2}" width="12" height="${h}" rx="6" fill="${ink}"/>`,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="1024" height="1024"><rect x="2" y="2" width="124" height="124" rx="32" fill="${bg}" stroke="#41454f" stroke-width="3"/>${bars}${state === "warning" ? '<circle cx="102" cy="102" r="20" fill="#fbbf24" stroke="#17191f" stroke-width="5"/>' : ""}</svg>`;
  const file = resolve(out, state + ".svg");
  writeFileSync(file, svg);
  const cli = (...args) =>
    execFileSync(
      process.execPath,
      [resolve("node_modules/@tauri-apps/cli/tauri.js"), "icon", file, ...args],
      { windowsHide: true, shell: false, stdio: ["ignore", "pipe", "pipe"] },
    );
  if (state === "idle") {
    copyFileSync(file, "public/localvoice.svg");
    cli("-o", "src-tauri/icons");
    copyFileSync("src-tauri/icons/icon.png", "src-tauri/icons/logo.png");
  }
  cli("-o", out, "--png", "64");
  const name = state === "warning" ? "idle_warning" : state;
  for (const dest of [
    "tray_" + name,
    "tray_" + name + "_dark",
    name.replace("idle", "handy"),
  ]) {
    copyFileSync(
      resolve(out, "64x64.png"),
      "src-tauri/resources/" + dest + ".png",
    );
  }
}
