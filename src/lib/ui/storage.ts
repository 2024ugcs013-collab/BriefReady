import type {
  AuditRequestMode,
  AuditResponse,
  CompiledWorkspace,
} from "@/types/briefready";

export const STORAGE_KEY = "briefready_state_v1";

export interface PersistedWorkspaceState {
  version: 1;
  rawText: string;
  auditMode: AuditRequestMode;
  privacyScrub: boolean;
  selectedScenarioId: string | null;
  auditResponse: AuditResponse | null;
  workspace: CompiledWorkspace | null;
  lastScrubCount: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidWorkspace(value: unknown): value is CompiledWorkspace {
  if (!isObject(value)) return false;
  return (
    typeof value.submittedText === "string" &&
    Array.isArray(value.highlights) &&
    Array.isArray(value.auditCards) &&
    Array.isArray(value.briefSections) &&
    value.briefSections.length === 6 &&
    Array.isArray(value.deliverablesChecklist) &&
    Array.isArray(value.clientQuestions) &&
    Array.isArray(value.overflowQuestions) &&
    isObject(value.readiness) &&
    typeof value.readiness.score === "number"
  );
}

function isValidAuditResponse(value: unknown): value is AuditResponse {
  if (!isObject(value)) return false;
  return (
    isObject(value.normalizedInput) &&
    isObject(value.preScan) &&
    isObject(value.playbook) &&
    isObject(value.verification) &&
    isObject(value.transparency) &&
    typeof value.transparency.executionMode === "string" &&
    isValidWorkspace(value.workspace)
  );
}

function isValidAuditMode(value: unknown): value is AuditRequestMode {
  return value === "auto" || value === "offline_rules";
}

/**
 * Safely parses and validates persisted workspace JSON from localStorage.
 * Returns `null` on corrupted JSON, wrong schema version, or invalid shape.
 */
export function parsePersistedWorkspace(
  rawJson: string | null,
): PersistedWorkspaceState | null {
  if (!rawJson) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  if (!isObject(parsed) || parsed.version !== 1) {
    return null;
  }

  if (typeof parsed.rawText !== "string") {
    return null;
  }

  const auditMode: AuditRequestMode = isValidAuditMode(parsed.auditMode)
    ? parsed.auditMode
    : "auto";
  const privacyScrub =
    typeof parsed.privacyScrub === "boolean" ? parsed.privacyScrub : false;
  const selectedScenarioId =
    typeof parsed.selectedScenarioId === "string" ||
    parsed.selectedScenarioId === null
      ? parsed.selectedScenarioId
      : null;
  const lastScrubCount =
    typeof parsed.lastScrubCount === "number" &&
    Number.isFinite(parsed.lastScrubCount) &&
    parsed.lastScrubCount >= 0
      ? Math.floor(parsed.lastScrubCount)
      : 0;

  const workspace =
    parsed.workspace === null
      ? null
      : isValidWorkspace(parsed.workspace)
        ? parsed.workspace
        : null;

  const auditResponse =
    parsed.auditResponse === null
      ? null
      : isValidAuditResponse(parsed.auditResponse)
        ? parsed.auditResponse
        : null;

  // If auditResponse failed validation while workspace existed, drop both if mismatched.
  if (parsed.workspace !== null && workspace === null) {
    return null;
  }

  return {
    version: 1,
    rawText: parsed.rawText,
    auditMode,
    privacyScrub,
    selectedScenarioId,
    auditResponse,
    workspace,
    lastScrubCount,
  };
}

export function loadPersistedWorkspace(): PersistedWorkspaceState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = parsePersistedWorkspace(raw);
    if (raw !== null && parsed === null) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedWorkspace(state: Omit<PersistedWorkspaceState, "version">): void {
  if (typeof window === "undefined") return;
  try {
    const payload: PersistedWorkspaceState = {
      version: 1,
      ...state,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota or private-browsing storage errors cleanly.
  }
}

export function clearPersistedWorkspace(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors cleanly.
  }
}
