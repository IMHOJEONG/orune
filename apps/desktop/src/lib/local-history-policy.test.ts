import { describe, expect, test } from "bun:test";
import {
  canStoreRawResultText,
  defaultLocalHistoryPolicy,
  getActiveResultStorageOption,
} from "./local-history-policy";

describe("local history policy", () => {
  test("defaults to metadata-only result persistence", () => {
    expect(defaultLocalHistoryPolicy.activeResultStorageMode).toBe(
      "metadata-only",
    );
    expect(defaultLocalHistoryPolicy.retentionDays).toBe(30);
    expect(defaultLocalHistoryPolicy.exportMode).toBe("sanitized-allowlist");
    expect(defaultLocalHistoryPolicy.deleteMode).toBe("hard-delete");
    expect(canStoreRawResultText(defaultLocalHistoryPolicy)).toBe(false);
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
});
