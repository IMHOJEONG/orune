import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import {
  canDeleteReturnRowBodies,
  canExportLocalHistoryField,
  canStoreRawResultText,
  defaultLocalHistoryPolicy,
  getActiveResultStorageOption,
  localHistoryExcludedFieldIds,
  localHistoryExportFieldIds,
} from "./local-history-policy";

describe("local history policy", () => {
  test("defaults to metadata-only result persistence", () => {
    expect(defaultLocalHistoryPolicy.activeResultStorageMode).toBe(
      "metadata-only",
    );
    expect(defaultLocalHistoryPolicy.retentionDays).toBe(30);
    expect(defaultLocalHistoryPolicy.exportMode).toBe("sanitized-allowlist");
    expect(defaultLocalHistoryPolicy.deleteMode).toBe("hard-delete");
    expect(defaultLocalHistoryPolicy.deleteReturnMode).toBe("counts-only");
    expect(canStoreRawResultText(defaultLocalHistoryPolicy)).toBe(false);
    expect(canDeleteReturnRowBodies(defaultLocalHistoryPolicy)).toBe(false);
  });

  test("keeps raw result storage unavailable until an explicit policy exists", () => {
    const rawResultOption = defaultLocalHistoryPolicy.resultStorageOptions.find(
      (option) => option.id === "raw-result",
    );
    const hypotheticalRawPolicy = {
      ...defaultLocalHistoryPolicy,
      activeResultStorageMode: "raw-result" as const,
      resultStorageOptions: defaultLocalHistoryPolicy.resultStorageOptions.map(
        (option) =>
          option.id === "raw-result" ? { ...option, enabled: true } : option,
      ),
    };

    expect(rawResultOption?.enabled).toBe(false);
    expect(getActiveResultStorageOption()?.id).toBe("metadata-only");
    expect(canStoreRawResultText(hypotheticalRawPolicy)).toBe(false);
  });

  test("mirrors native export and forbidden field policies", () => {
    const nativeStorageSource = readNativeStorageSource();

    expect([...localHistoryExportFieldIds]).toEqual(
      parseRustStringArray(nativeStorageSource, "LOCAL_HISTORY_EXPORT_COLUMNS"),
    );
    expect([...localHistoryExcludedFieldIds]).toEqual(
      parseRustStringArray(
        nativeStorageSource,
        "LOCAL_HISTORY_FORBIDDEN_COLUMNS",
      ),
    );
  });

  test("keeps raw result fields excluded from export", () => {
    const maliciousPolicy = {
      ...defaultLocalHistoryPolicy,
      exportFields: [
        ...defaultLocalHistoryPolicy.exportFields,
        {
          id: "raw_result",
          label: "Raw Result",
          disposition: "exported" as const,
          reason: "Injected caller policy.",
        },
      ],
    };

    for (const field of ["raw_result", "result_body", "result_text"]) {
      expect(canExportLocalHistoryField(field)).toBe(false);
      expect(canExportLocalHistoryField(field, maliciousPolicy)).toBe(false);
      expect(localHistoryExcludedFieldIds).toContain(
        field as (typeof localHistoryExcludedFieldIds)[number],
      );
    }

    expect(canExportLocalHistoryField("event_name", maliciousPolicy)).toBe(
      true,
    );
    expect(defaultLocalHistoryPolicy.exportFields).not.toContainEqual(
      expect.objectContaining({ id: "result_body" }),
    );
  });
});

function readNativeStorageSource() {
  for (const path of [
    "src-tauri/src/storage/mod.rs",
    "apps/desktop/src-tauri/src/storage/mod.rs",
  ]) {
    if (existsSync(path)) {
      return readFileSync(path, "utf8");
    }
  }

  throw new Error("Unable to locate native storage module.");
}

function parseRustStringArray(source: string, constantName: string) {
  const match = source.match(
    new RegExp(`pub const ${constantName}: &\\[&str\\] = &\\[([\\s\\S]*?)\\];`),
  );

  if (!match) {
    throw new Error(`Unable to parse ${constantName}.`);
  }

  return Array.from(match[1].matchAll(/"([^"]+)"/g), ([, value]) => value);
}
