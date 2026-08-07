import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const appName = "Orune.app";
const bundlePath = findBundlePath();
const localInstallPath = resolve(".orune/install", appName);
const applicationsInstallPath = `/Applications/${appName}`;

const args = new Set(process.argv.slice(2));
const installToApplications = args.has("--applications");
const shouldOpen = args.has("--open");
const shouldPrintPath = args.has("--print-path");
const targetPath = installToApplications
  ? applicationsInstallPath
  : localInstallPath;

if (process.platform !== "darwin") {
  fail("Desktop app install helper currently supports macOS app bundles only.");
}

if (!existsSync(bundlePath)) {
  fail(
    [
      `Tauri app bundle was not found at ${bundlePath}.`,
      "Build it first with: bun run desktop:build:app",
    ].join("\n"),
  );
}

mkdirSync(dirname(targetPath), { recursive: true });

if (existsSync(targetPath)) {
  rmSync(targetPath, { recursive: true, force: true });
}

cpSync(bundlePath, targetPath, { recursive: true });

if (shouldPrintPath) {
  console.log(targetPath);
} else {
  console.log(`Installed ${appName} to ${targetPath}`);
}

if (shouldOpen) {
  const result = spawnSync("open", [targetPath], { stdio: "inherit" });

  if (result.status !== 0) {
    fail(`Failed to open ${targetPath}`);
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function findBundlePath() {
  const candidates = [
    resolve("target/release/bundle/macos", appName),
    resolve("apps/desktop/src-tauri/target/release/bundle/macos", appName),
  ];
  const bundlePath = candidates.find((candidate) => existsSync(candidate));

  return bundlePath ?? candidates[0] ?? "";
}
