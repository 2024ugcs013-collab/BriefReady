"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { VALIDATION_SCENARIOS } from "@/fixtures/scenarios";
import { normalizeInput } from "@/lib/normalizeInput";
import { restoreAuditResponsePii, scrubPii } from "@/lib/privacy/piiScrubber";
import {
  clearPersistedWorkspace,
  loadPersistedWorkspace,
  savePersistedWorkspace,
} from "@/lib/ui/storage";
import { computeReadinessSummary } from "@/lib/verifier/compileWorkspace";
import {
  DEFAULT_UNRESOLVED_LABEL,
  type AuditCardStatus,
  type AuditRequestMode,
  type AuditResponse,
  type ChecklistItem,
  type CompiledWorkspace,
  type ScopeAuditCard,
  type ScopeAuditFilter,
} from "@/types/briefready";

export type WorkbenchTab = "audit" | "brief" | "checklist" | "questions";
export type ViewMode = "landing" | "workbench";

export interface UseWorkspaceState {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  rawText: string;
  setRawText: (text: string) => void;
  auditMode: AuditRequestMode;
  setAuditMode: (mode: AuditRequestMode) => void;
  privacyScrub: boolean;
  setPrivacyScrub: (enabled: boolean) => void;
  selectedScenarioId: string | null;
  loadScenario: (scenarioId: string) => void;
  auditResponse: AuditResponse | null;
  workspace: CompiledWorkspace | null;
  isAuditing: boolean;
  error: string;
  clearError: () => void;
  activeTab: WorkbenchTab;
  setActiveTab: (tab: WorkbenchTab) => void;
  auditFilter: ScopeAuditFilter;
  setAuditFilter: (filter: ScopeAuditFilter) => void;
  focusedAuditId: string | null;
  focusAuditItem: (auditId: string | null, switchToAudit?: boolean) => void;
  lastScrubCount: number;
  runAudit: (overrideText?: string, openWorkbench?: boolean) => Promise<boolean>;
  resolveAuditCard: (
    cardId: string,
    resolutionText: string,
    markAsDeliverable?: boolean,
  ) => void;
  overrideAuditCardStatus: (cardId: string, nextStatus: AuditCardStatus) => void;
  editBriefSlot: (slotId: string, value: string) => void;
  promoteBriefSlot: (slotId: string, confirmedValue: string) => void;
  toggleChecklistItem: (itemId: string) => void;
  resolveQuestion: (questionId: string, answer: string) => void;
  reopenQuestion: (questionId: string) => void;
  resetToLanding: () => void;
  openEmptyWorkbench: () => void;
  clearWorkspace: () => void;
}

function isErrorPayload(value: unknown): value is { error: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  );
}

const DEFAULT_SAMPLE = VALIDATION_SCENARIOS[1]?.rawText ?? "";

function recomputeWorkspace(ws: CompiledWorkspace): CompiledWorkspace {
  return {
    ...ws,
    readiness: computeReadinessSummary({
      auditCards: ws.auditCards,
      briefSections: ws.briefSections,
      clientQuestions: ws.clientQuestions,
      overflowQuestions: ws.overflowQuestions,
    }),
  };
}

export function useWorkspace(): UseWorkspaceState {
  const [viewMode, setViewMode] = useState<ViewMode>("landing");
  const [rawText, setRawTextState] = useState<string>(DEFAULT_SAMPLE);
  const [auditMode, setAuditMode] = useState<AuditRequestMode>("auto");
  const [privacyScrub, setPrivacyScrub] = useState<boolean>(false);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(
    VALIDATION_SCENARIOS[1]?.id ?? null,
  );
  const [auditResponse, setAuditResponse] = useState<AuditResponse | null>(null);
  const [workspace, setWorkspace] = useState<CompiledWorkspace | null>(null);
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("audit");
  const [auditFilter, setAuditFilter] = useState<ScopeAuditFilter>("all");
  const [focusedAuditId, setFocusedAuditId] = useState<string | null>(null);
  const [lastScrubCount, setLastScrubCount] = useState<number>(0);

  const previousAuditRef = useRef<{
    text: string;
    confirmedQuotes: string[];
  } | null>(null);
  const hydratedRef = useRef(false);

  // Safe SSR hydration from versioned localStorage (`briefready_state_v1`).
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = loadPersistedWorkspace();
      if (saved) {
        setRawTextState(saved.rawText);
        setAuditMode(saved.auditMode);
        setPrivacyScrub(saved.privacyScrub);
        setSelectedScenarioId(saved.selectedScenarioId);
        setAuditResponse(saved.auditResponse);
        setWorkspace(saved.workspace);
        setLastScrubCount(saved.lastScrubCount);
        if (saved.workspace) {
          previousAuditRef.current = {
            text: saved.workspace.submittedText,
            confirmedQuotes: saved.workspace.auditCards
              .filter((c) => c.status === "confirmed" && c.quote)
              .map((c) => c.quote as string),
          };
        }
      }
      hydratedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    savePersistedWorkspace({
      rawText,
      auditMode,
      privacyScrub,
      selectedScenarioId,
      auditResponse,
      workspace,
      lastScrubCount,
    });
  }, [
    auditMode,
    auditResponse,
    lastScrubCount,
    privacyScrub,
    rawText,
    selectedScenarioId,
    workspace,
  ]);

  const setRawText = useCallback((text: string) => {
    setRawTextState(text);
    setError("");
  }, []);

  const clearError = useCallback(() => setError(""), []);

  const loadScenario = useCallback((scenarioId: string) => {
    const scenario = VALIDATION_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) return;
    setSelectedScenarioId(scenario.id);
    setRawTextState(scenario.rawText);
    setError("");
  }, []);

  const focusAuditItem = useCallback(
    (auditId: string | null, switchToAudit = false) => {
      setFocusedAuditId(auditId);
      if (switchToAudit && auditId) {
        setActiveTab("audit");
        setAuditFilter("all");
      }
    },
    [],
  );

  const runAudit = useCallback(
    async (overrideText?: string, openWorkbench = true): Promise<boolean> => {
      const targetText = (overrideText ?? rawText).trim();
      if (!targetText) {
        setError("Please enter or paste a client message before running an audit.");
        return false;
      }

      setError("");
      setIsAuditing(true);

      try {
        const originalText = overrideText ?? rawText;
        // Stage 1 runs identically on client and server so UTF-16 offsets match 1:1.
        const clientNormalized = normalizeInput(originalText).normalizedText;
        let outgoingText = clientNormalized;
        let replacements: ReturnType<typeof scrubPii>["replacements"] = [];

        if (privacyScrub) {
          const scrubbed = scrubPii(clientNormalized);
          outgoingText = scrubbed.scrubbedText;
          replacements = scrubbed.replacements;
          setLastScrubCount(replacements.length);
        } else {
          setLastScrubCount(0);
        }

        const prev = previousAuditRef.current;
        const body: Record<string, unknown> = {
          rawText: outgoingText,
          mode: auditMode,
          privacyScrubbed: privacyScrub,
        };

        if (prev && prev.text !== outgoingText) {
          body.previousAuditText = prev.text;
          body.previousConfirmedQuotes = prev.confirmedQuotes;
        }

        const response = await fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        const payload: unknown = await response.json();

        if (!response.ok) {
          throw new Error(
            isErrorPayload(payload)
              ? payload.error
              : "The audit could not be completed. Please try again.",
          );
        }

        let typedResponse = payload as AuditResponse;
        if (privacyScrub && replacements.length > 0) {
          typedResponse = restoreAuditResponsePii(typedResponse, replacements);
        }

        previousAuditRef.current = {
          text: typedResponse.workspace.submittedText,
          confirmedQuotes: typedResponse.workspace.auditCards
            .filter((c) => c.status === "confirmed" && c.quote)
            .map((c) => c.quote as string),
        };

        setAuditResponse(typedResponse);
        setWorkspace(typedResponse.workspace);
        setFocusedAuditId(null);
        setAuditFilter("all");
        setActiveTab("audit");
        if (openWorkbench) {
          setViewMode("workbench");
        }
        return true;
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "The audit could not be completed. Please try again.",
        );
        return false;
      } finally {
        setIsAuditing(false);
      }
    },
    [auditMode, privacyScrub, rawText],
  );

  const resolveAuditCard = useCallback(
    (cardId: string, resolutionText: string, markAsDeliverable = false) => {
      const trimmed = resolutionText.trim();
      if (!trimmed) return;

      setWorkspace((prev) => {
        if (!prev) return prev;
        let targetCard: ScopeAuditCard | undefined;

        const auditCards = prev.auditCards.map((card) => {
          if (card.id !== cardId) return card;
          targetCard = card;
          return {
            ...card,
            status: "confirmed" as const,
            provenance: "confirmed_edited" as const,
            resolvedText: trimmed,
            title: trimmed,
            isDeliverable: markAsDeliverable || card.isDeliverable,
          };
        });

        const briefSections = prev.briefSections.map((section) => ({
          ...section,
          slots: section.slots.map((slot) => {
            if (slot.linkedAuditId !== cardId) return slot;
            return {
              ...slot,
              value: trimmed,
              provenance: "confirmed_edited" as const,
              isDeliverable: markAsDeliverable || slot.isDeliverable,
            };
          }),
        }));

        const resolveQ = (q: CompiledWorkspace["clientQuestions"][number]) => {
          if (q.linkedAuditIds.includes(cardId)) {
            return { ...q, resolved: true, resolvedAnswer: trimmed };
          }
          return q;
        };

        let deliverablesChecklist = prev.deliverablesChecklist;
        if (
          targetCard &&
          (markAsDeliverable || targetCard.bucket === "deliverables_pages") &&
          !deliverablesChecklist.some((item) => item.linkedAuditId === cardId)
        ) {
          const newItem: ChecklistItem = {
            id: `chk_${cardId}`,
            bucket: targetCard.bucket,
            text: trimmed,
            checked: false,
            provenance: "confirmed_edited",
            sourceQuote: targetCard.quote,
            span: targetCard.span,
            linkedAuditId: cardId,
          };
          deliverablesChecklist = [...deliverablesChecklist, newItem];
        } else {
          deliverablesChecklist = deliverablesChecklist.map((item) =>
            item.linkedAuditId === cardId
              ? { ...item, text: trimmed, provenance: "confirmed_edited" as const }
              : item,
          );
        }

        return recomputeWorkspace({
          ...prev,
          auditCards,
          briefSections,
          deliverablesChecklist,
          clientQuestions: prev.clientQuestions.map(resolveQ),
          overflowQuestions: prev.overflowQuestions.map(resolveQ),
        });
      });
    },
    [],
  );

  const overrideAuditCardStatus = useCallback(
    (cardId: string, nextStatus: AuditCardStatus) => {
      setWorkspace((prev) => {
        if (!prev) return prev;
        const originalCard = auditResponse?.workspace.auditCards.find(
          (c) => c.id === cardId,
        );

        const auditCards = prev.auditCards.map((card) => {
          if (card.id !== cardId) return card;
          if (nextStatus === "confirmed") {
            return {
              ...card,
              status: "confirmed" as const,
              provenance: card.quote
                ? ("confirmed_quote" as const)
                : ("confirmed_edited" as const),
            };
          }
          return {
            ...card,
            status: nextStatus,
            provenance: "to_be_confirmed" as const,
            resolvedText: undefined,
            title: originalCard?.title ?? card.title,
          };
        });

        const briefSections = prev.briefSections.map((section) => ({
          ...section,
          slots: section.slots.map((slot) => {
            if (slot.linkedAuditId !== cardId) return slot;
            if (nextStatus === "confirmed") {
              return {
                ...slot,
                value: slot.value === DEFAULT_UNRESOLVED_LABEL ? slot.label : slot.value,
                provenance: slot.sourceQuote
                  ? ("confirmed_quote" as const)
                  : ("confirmed_edited" as const),
              };
            }
            return {
              ...slot,
              value: DEFAULT_UNRESOLVED_LABEL,
              provenance: "to_be_confirmed" as const,
            };
          }),
        }));

        let deliverablesChecklist = prev.deliverablesChecklist;
        if (nextStatus === "confirmed") {
          const restoredCard = auditCards.find((c) => c.id === cardId);
          if (
            restoredCard &&
            (restoredCard.isDeliverable ||
              restoredCard.bucket === "deliverables_pages") &&
            !deliverablesChecklist.some((item) => item.linkedAuditId === cardId)
          ) {
            deliverablesChecklist = [
              ...deliverablesChecklist,
              {
                id: `chk_${cardId}`,
                bucket: restoredCard.bucket,
                text: restoredCard.resolvedText ?? restoredCard.title,
                checked: false,
                provenance: restoredCard.provenance === "confirmed_quote"
                  ? "confirmed_quote"
                  : "confirmed_edited",
                sourceQuote: restoredCard.quote,
                span: restoredCard.span,
                linkedAuditId: cardId,
              },
            ];
          }
        } else {
          deliverablesChecklist = deliverablesChecklist.filter(
            (item) => item.linkedAuditId !== cardId,
          );
        }

        const reopenQ = (q: CompiledWorkspace["clientQuestions"][number]) => {
          if (nextStatus !== "confirmed" && q.linkedAuditIds.includes(cardId)) {
            return { ...q, resolved: false, resolvedAnswer: undefined };
          }
          return q;
        };

        return recomputeWorkspace({
          ...prev,
          auditCards,
          briefSections,
          deliverablesChecklist,
          clientQuestions: prev.clientQuestions.map(reopenQ),
          overflowQuestions: prev.overflowQuestions.map(reopenQ),
        });
      });
    },
    [auditResponse],
  );

  const editBriefSlot = useCallback((slotId: string, value: string) => {
    const trimmed = value.trim();
    const isResolved =
      trimmed.length > 0 &&
      trimmed.toLowerCase() !== DEFAULT_UNRESOLVED_LABEL.toLowerCase();

    setWorkspace((prev) => {
      if (!prev) return prev;
      let linkedAuditId: string | undefined;

      const briefSections = prev.briefSections.map((section) => ({
        ...section,
        slots: section.slots.map((slot) => {
          if (slot.id !== slotId) return slot;
          linkedAuditId = slot.linkedAuditId;
          return {
            ...slot,
            value: isResolved ? trimmed : DEFAULT_UNRESOLVED_LABEL,
            provenance: isResolved
              ? ("confirmed_edited" as const)
              : ("to_be_confirmed" as const),
          };
        }),
      }));

      const auditCards = linkedAuditId
        ? prev.auditCards.map((card) => {
            if (card.id !== linkedAuditId) return card;
            return {
              ...card,
              status: isResolved ? ("confirmed" as const) : ("unclear" as const),
              provenance: isResolved
                ? ("confirmed_edited" as const)
                : ("to_be_confirmed" as const),
              resolvedText: isResolved ? trimmed : undefined,
            };
          })
        : prev.auditCards;

      let deliverablesChecklist = prev.deliverablesChecklist.map((item) => {
        if (!linkedAuditId || item.linkedAuditId !== linkedAuditId) return item;
        return {
          ...item,
          text: isResolved ? trimmed : item.text,
          provenance: "confirmed_edited" as const,
        };
      });

      if (isResolved && linkedAuditId) {
        const linkedCard = auditCards.find((c) => c.id === linkedAuditId);
        if (
          linkedCard &&
          (linkedCard.isDeliverable ||
            linkedCard.bucket === "deliverables_pages") &&
          !deliverablesChecklist.some(
            (item) => item.linkedAuditId === linkedAuditId,
          )
        ) {
          deliverablesChecklist = [
            ...deliverablesChecklist,
            {
              id: `chk_${linkedAuditId}`,
              bucket: linkedCard.bucket,
              text: trimmed,
              checked: false,
              provenance: "confirmed_edited",
              sourceQuote: linkedCard.quote,
              span: linkedCard.span,
              linkedAuditId,
            },
          ];
        }
      }

      const updateQ = (q: CompiledWorkspace["clientQuestions"][number]) => {
        if (!linkedAuditId || !q.linkedAuditIds.includes(linkedAuditId)) return q;
        return isResolved
          ? { ...q, resolved: true, resolvedAnswer: trimmed }
          : { ...q, resolved: false, resolvedAnswer: undefined };
      };

      return recomputeWorkspace({
        ...prev,
        auditCards,
        briefSections,
        deliverablesChecklist: isResolved
          ? deliverablesChecklist
          : deliverablesChecklist.filter(
              (item) => item.linkedAuditId !== linkedAuditId,
            ),
        clientQuestions: prev.clientQuestions.map(updateQ),
        overflowQuestions: prev.overflowQuestions.map(updateQ),
      });
    });
  }, []);

  const promoteBriefSlot = useCallback(
    (slotId: string, confirmedValue: string) => {
      const trimmed = confirmedValue.trim();
      if (!trimmed) return;

      setWorkspace((prev) => {
        if (!prev) return prev;
        let promotedSlotBucket: ChecklistItem["bucket"] | undefined;
        let linkedAuditId: string | undefined;
        let sourceQuote: string | undefined;
        let span: ChecklistItem["span"] | undefined;

        const briefSections = prev.briefSections.map((section) => ({
          ...section,
          slots: section.slots.map((slot) => {
            if (slot.id !== slotId) return slot;
            promotedSlotBucket = slot.bucket;
            linkedAuditId = slot.linkedAuditId;
            sourceQuote = slot.sourceQuote;
            span = slot.span;
            return {
              ...slot,
              value: trimmed,
              provenance: "confirmed_edited" as const,
            };
          }),
        }));

        const auditCards = linkedAuditId
          ? prev.auditCards.map((card) =>
              card.id === linkedAuditId
                ? {
                    ...card,
                    status: "confirmed" as const,
                    provenance: "confirmed_edited" as const,
                    resolvedText: trimmed,
                    title: trimmed,
                  }
                : card,
            )
          : prev.auditCards;

        const updateQ = (q: CompiledWorkspace["clientQuestions"][number]) =>
          linkedAuditId && q.linkedAuditIds.includes(linkedAuditId)
            ? { ...q, resolved: true, resolvedAnswer: trimmed }
            : q;

        let deliverablesChecklist = prev.deliverablesChecklist;
        if (
          promotedSlotBucket === "deliverables_pages" &&
          !deliverablesChecklist.some(
            (item) =>
              item.id === `chk_${slotId}` ||
              (linkedAuditId && item.linkedAuditId === linkedAuditId),
          )
        ) {
          deliverablesChecklist = [
            ...deliverablesChecklist,
            {
              id: `chk_${linkedAuditId ?? slotId}`,
              bucket: promotedSlotBucket,
              text: trimmed,
              checked: false,
              provenance: "confirmed_edited",
              sourceQuote,
              span,
              linkedAuditId,
            },
          ];
        }

        return recomputeWorkspace({
          ...prev,
          auditCards,
          briefSections,
          deliverablesChecklist,
          clientQuestions: prev.clientQuestions.map(updateQ),
          overflowQuestions: prev.overflowQuestions.map(updateQ),
        });
      });
    },
    [],
  );

  const toggleChecklistItem = useCallback((itemId: string) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverablesChecklist: prev.deliverablesChecklist.map((item) =>
          item.id === itemId ? { ...item, checked: !item.checked } : item,
        ),
      };
    });
  }, []);

  const resolveQuestion = useCallback((questionId: string, answer: string) => {
    const trimmed = answer.trim();
    if (!trimmed) return;

    setWorkspace((prev) => {
      if (!prev) return prev;
      const targetQ =
        prev.clientQuestions.find((q) => q.id === questionId) ??
        prev.overflowQuestions.find((q) => q.id === questionId);
      const linkedIds = new Set(targetQ?.linkedAuditIds ?? []);

      const markResolved = (q: CompiledWorkspace["clientQuestions"][number]) =>
        q.id === questionId
          ? { ...q, resolved: true, resolvedAnswer: trimmed }
          : q;

      const auditCards = prev.auditCards.map((card) => {
        if (!linkedIds.has(card.id) || card.status === "confirmed") return card;
        return {
          ...card,
          status: "confirmed" as const,
          provenance: "confirmed_edited" as const,
          resolvedText: trimmed,
        };
      });

      const briefSections = prev.briefSections.map((section) => ({
        ...section,
        slots: section.slots.map((slot) => {
          if (
            !slot.linkedAuditId ||
            !linkedIds.has(slot.linkedAuditId) ||
            slot.provenance !== "to_be_confirmed"
          ) {
            return slot;
          }
          return {
            ...slot,
            value: trimmed,
            provenance: "confirmed_edited" as const,
          };
        }),
      }));

      let deliverablesChecklist = prev.deliverablesChecklist;
      for (const card of auditCards) {
        if (
          linkedIds.has(card.id) &&
          (card.isDeliverable || card.bucket === "deliverables_pages") &&
          !deliverablesChecklist.some((item) => item.linkedAuditId === card.id)
        ) {
          deliverablesChecklist = [
            ...deliverablesChecklist,
            {
              id: `chk_${card.id}`,
              bucket: card.bucket,
              text: trimmed,
              checked: false,
              provenance: "confirmed_edited",
              sourceQuote: card.quote,
              span: card.span,
              linkedAuditId: card.id,
            },
          ];
        }
      }

      return recomputeWorkspace({
        ...prev,
        auditCards,
        briefSections,
        deliverablesChecklist,
        clientQuestions: prev.clientQuestions.map(markResolved),
        overflowQuestions: prev.overflowQuestions.map(markResolved),
      });
    });
  }, []);

  const reopenQuestion = useCallback((questionId: string) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      const reopen = (q: CompiledWorkspace["clientQuestions"][number]) =>
        q.id === questionId
          ? { ...q, resolved: false, resolvedAnswer: undefined }
          : q;

      return recomputeWorkspace({
        ...prev,
        clientQuestions: prev.clientQuestions.map(reopen),
        overflowQuestions: prev.overflowQuestions.map(reopen),
      });
    });
  }, []);

  const resetToLanding = useCallback(() => {
    setViewMode("landing");
    setError("");
  }, []);

  const openEmptyWorkbench = useCallback(() => {
    setViewMode("workbench");
    setError("");
  }, []);

  const clearWorkspace = useCallback(() => {
    clearPersistedWorkspace();
    previousAuditRef.current = null;
    setRawTextState("");
    setSelectedScenarioId(null);
    setAuditResponse(null);
    setWorkspace(null);
    setFocusedAuditId(null);
    setAuditFilter("all");
    setActiveTab("audit");
    setLastScrubCount(0);
    setError("");
  }, []);

  return {
    viewMode,
    setViewMode,
    rawText,
    setRawText,
    auditMode,
    setAuditMode,
    privacyScrub,
    setPrivacyScrub,
    selectedScenarioId,
    loadScenario,
    auditResponse,
    workspace,
    isAuditing,
    error,
    clearError,
    activeTab,
    setActiveTab,
    auditFilter,
    setAuditFilter,
    focusedAuditId,
    focusAuditItem,
    lastScrubCount,
    runAudit,
    resolveAuditCard,
    overrideAuditCardStatus,
    editBriefSlot,
    promoteBriefSlot,
    toggleChecklistItem,
    resolveQuestion,
    reopenQuestion,
    resetToLanding,
    openEmptyWorkbench,
    clearWorkspace,
  };
}
