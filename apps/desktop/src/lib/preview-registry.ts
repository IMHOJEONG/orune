import type {
  CommandPreview,
  CommandPreviewExecutionStatus,
  CommandPreviewRecord,
  RiskLevel,
} from "@orune/shared";

const DEFAULT_PREVIEW_TTL_MS = 5 * 60 * 1000;

const previewRegistry = new Map<string, CommandPreviewRecord>();

export type DesktopCommandPreview = CommandPreviewRecord;

export type PreviewRegistryResult = {
  ok: boolean;
  reason: string;
  preview?: DesktopCommandPreview;
};

type RegistryOptions = {
  now?: Date;
};

type CreatePreviewOptions = RegistryOptions & {
  previewId?: string;
  ttlMs?: number;
};

export function createPreviewRecord(
  preview: CommandPreview,
  options: CreatePreviewOptions = {},
): DesktopCommandPreview {
  const now = options.now ?? new Date();
  const ttlMs = options.ttlMs ?? DEFAULT_PREVIEW_TTL_MS;
  const record: DesktopCommandPreview = {
    ...preview,
    previewId: options.previewId ?? createPreviewId(),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
    executionStatus: getInitialExecutionStatus(preview),
  };

  previewRegistry.set(record.previewId, record);
  return record;
}

export function storePreviewRecord(
  record: DesktopCommandPreview,
): DesktopCommandPreview {
  previewRegistry.set(record.previewId, record);
  return record;
}

export function approvePreviewRecord(
  previewId: string,
  options: RegistryOptions = {},
): PreviewRegistryResult {
  const now = options.now ?? new Date();
  const record = previewRegistry.get(previewId);

  if (!record) {
    return fail(`Preview ${formatPreviewId(previewId)} was not found.`);
  }

  if (isExpired(record, now)) {
    return fail("Preview expired before approval.", markExpired(record));
  }

  if (!record.allowed) {
    return fail("Blocked previews cannot be approved.", record);
  }

  if (!record.requiresApproval) {
    const ready = updatePreview(record, {
      executionStatus: "execute-ready",
    });

    return {
      ok: true,
      reason: "Approval is not required for this preview.",
      preview: ready,
    };
  }

  const approved = updatePreview(record, {
    approvedAt: now.toISOString(),
    executionStatus: "approved",
  });

  return {
    ok: true,
    reason: `Approved ${formatPreviewId(previewId)}.`,
    preview: approved,
  };
}

export function stagePreviewExecution(
  previewId: string,
  expectedInstruction: string,
  options: RegistryOptions = {},
): PreviewRegistryResult {
  const now = options.now ?? new Date();
  const record = previewRegistry.get(previewId);

  if (!record) {
    return fail(`Preview ${formatPreviewId(previewId)} was not found.`);
  }

  if (isExpired(record, now)) {
    return fail("Preview expired before execution.", markExpired(record));
  }

  if (record.instruction.trim() !== expectedInstruction.trim()) {
    return fail(
      "Preview instruction does not match the execution request.",
      record,
    );
  }

  if (!record.allowed) {
    return fail("Blocked previews cannot be executed.", record);
  }

  if (record.requiresApproval && !record.approvedAt) {
    return fail("This preview requires approval before execution.", record);
  }

  if (requiresExplicitApproval(record.risk) && !record.approvedAt) {
    return fail(
      `${record.risk} previews require approval before execution.`,
      record,
    );
  }

  const ready = updatePreview(record, {
    executionStatus: "execute-ready",
  });

  return {
    ok: true,
    reason: `Execution is staged for ${formatPreviewId(previewId)}.`,
    preview: ready,
  };
}

export function getPreviewRecord(
  previewId: string,
  options: RegistryOptions = {},
): DesktopCommandPreview | undefined {
  const record = previewRegistry.get(previewId);

  if (!record) {
    return undefined;
  }

  const now = options.now ?? new Date();
  return isExpired(record, now) ? markExpired(record) : record;
}

export function clearPreviewRegistry() {
  previewRegistry.clear();
}

function getInitialExecutionStatus(
  preview: CommandPreview,
): CommandPreviewExecutionStatus {
  if (!preview.allowed) {
    return "blocked";
  }

  if (preview.requiresApproval) {
    return "approval-required";
  }

  return "previewed";
}

function requiresExplicitApproval(risk: RiskLevel) {
  return risk === "file-write" || risk === "external-write";
}

function isExpired(record: DesktopCommandPreview, now: Date) {
  return Date.parse(record.expiresAt) <= now.getTime();
}

function markExpired(record: DesktopCommandPreview) {
  if (record.executionStatus === "expired") {
    return record;
  }

  return updatePreview(record, {
    executionStatus: "expired",
  });
}

function updatePreview(
  record: DesktopCommandPreview,
  patch: Partial<DesktopCommandPreview>,
) {
  const next = {
    ...record,
    ...patch,
  };

  previewRegistry.set(record.previewId, next);
  return next;
}

function fail(
  reason: string,
  preview?: DesktopCommandPreview,
): PreviewRegistryResult {
  return {
    ok: false,
    reason,
    preview,
  };
}

function createPreviewId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `preview-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatPreviewId(previewId: string) {
  return previewId.slice(0, 8);
}
