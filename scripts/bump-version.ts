import { readFileSync, writeFileSync } from "node:fs";

const jsonVersionFiles = [
  "package.json",
  "apps/desktop/package.json",
  "packages/agents/package.json",
  "packages/command-preview/package.json",
  "packages/harness/package.json",
  "packages/shared/package.json",
] as const;

const rustManifestFiles = [
  "apps/desktop/src-tauri/Cargo.toml",
  "crates/orune-agents/Cargo.toml",
  "crates/orune-ai/Cargo.toml",
  "crates/orune-core/Cargo.toml",
  "crates/orune-harness/Cargo.toml",
  "crates/orune-policy/Cargo.toml",
] as const;

const rustPackageNames = [
  "orune-agents",
  "orune-ai",
  "orune-core",
  "orune-desktop",
  "orune-harness",
  "orune-policy",
] as const;

const tauriConfigFile = "apps/desktop/src-tauri/tauri.conf.json";
const cargoLockFile = "Cargo.lock";

type VersionEntry = {
  file: string;
  version: string;
};

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const targetVersion = args.find((arg) => arg !== "--check");

if (!checkOnly && !targetVersion) {
  fail("Usage: bun run version:bump <version>");
}

if (targetVersion && !isSemver(targetVersion)) {
  fail(`Version must be SemVer without a v prefix, got: ${targetVersion}`);
}

if (checkOnly) {
  checkVersions(targetVersion);
} else {
  bumpVersions(targetVersion as string);
}

function checkVersions(expectedVersion?: string) {
  const entries = readVersions();
  const baseline = expectedVersion ?? entries[0]?.version;
  const mismatches = entries.filter((entry) => entry.version !== baseline);

  if (!baseline) {
    fail("No version files were found.");
  }

  if (mismatches.length > 0) {
    console.error(`Expected version: ${baseline}`);
    for (const mismatch of mismatches) {
      console.error(`- ${mismatch.file}: ${mismatch.version}`);
    }
    process.exit(1);
  }

  console.log(`Version check passed: ${baseline}`);
}

function bumpVersions(version: string) {
  for (const file of jsonVersionFiles) {
    const json = readJson(file);
    json.version = version;
    writeJson(file, json);
  }

  writeJson(tauriConfigFile, {
    ...readJson(tauriConfigFile),
    version,
  });

  for (const file of rustManifestFiles) {
    writeFileSync(file, replaceCargoPackageVersion(readText(file), version), "utf8");
  }

  writeFileSync(cargoLockFile, replaceCargoLockVersions(readText(cargoLockFile), version), "utf8");

  console.log(`Updated Orune version to ${version}`);
}

function readVersions(): VersionEntry[] {
  return [
    ...jsonVersionFiles.map((file) => ({
      file,
      version: String(readJson(file).version),
    })),
    {
      file: tauriConfigFile,
      version: String(readJson(tauriConfigFile).version),
    },
    ...rustManifestFiles.map((file) => ({
      file,
      version: readCargoPackageVersion(file),
    })),
    ...readCargoLockVersions(),
  ];
}

function readJson(file: string) {
  return JSON.parse(readText(file)) as Record<string, unknown>;
}

function writeJson(file: string, value: Record<string, unknown>) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function readText(file: string) {
  return readFileSync(file, "utf8");
}

function readCargoPackageVersion(file: string) {
  const match = readText(file).match(/\[package\][\s\S]*?\nversion\s*=\s*"([^"]+)"/);

  if (!match?.[1]) {
    fail(`Could not read Cargo package version from ${file}`);
  }

  return match[1];
}

function replaceCargoPackageVersion(text: string, version: string) {
  return text.replace(
    /(\[package\][\s\S]*?\nversion\s*=\s*")([^"]+)(")/,
    `$1${version}$3`,
  );
}

function readCargoLockVersions(): VersionEntry[] {
  const text = readText(cargoLockFile);

  return rustPackageNames.map((packageName) => {
    const version = readCargoLockPackageVersion(text, packageName);

    return {
      file: `${cargoLockFile}:${packageName}`,
      version,
    };
  });
}

function readCargoLockPackageVersion(text: string, packageName: string) {
  const pattern = new RegExp(
    `name = "${escapeRegExp(packageName)}"\\nversion = "([^"]+)"`,
  );
  const match = text.match(pattern);

  if (!match?.[1]) {
    fail(`Could not read Cargo.lock version for ${packageName}`);
  }

  return match[1];
}

function replaceCargoLockVersions(text: string, version: string) {
  return rustPackageNames.reduce((nextText, packageName) => {
    const pattern = new RegExp(
      `(name = "${escapeRegExp(packageName)}"\\nversion = ")([^"]+)(")`,
    );

    return nextText.replace(pattern, `$1${version}$3`);
  }, text);
}

function isSemver(version: string) {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
    version,
  );
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
