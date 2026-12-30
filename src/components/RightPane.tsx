"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  CheckSquare,
  FileEdit,
  MessageCircleQuestion,
  ScanSearch,
} from "lucide-react";
import type { WorkbenchTab } from "@/hooks/useWorkspace";
import type { CompiledWorkspace, ScopeAuditFilter } from "@/types/briefready";
import ScopeAuditTab from "@/components/tabs/ScopeAuditTab";
import EditableBriefTab from "@/components/tabs/EditableBriefTab";
import DeliverablesChecklistTab from "@/components/tabs/DeliverablesChecklistTab";
import ClientQuestionsTab from "@/components/tabs/ClientQuestionsTab";

interface RightPaneProps {
  workspace: CompiledWorkspace;
  activeTab: WorkbenchTab;
  onChangeTab: (tab: WorkbenchTab) => void;
  auditFilter: ScopeAuditFilter;
  onChangeFilter: (filter: ScopeAuditFilter) => void;
  focusedAuditId: string | null;
  onFocusAuditId: (auditId: string | null) => void;
  onResolveCard: (cardId: string, text: string, markDeliverable?: boolean) => void;
  onOverrideCardStatus: (cardId: string, status: "confirmed" | "unclear" | "missing") => void;
  onEditBriefSlot: (slotId: string, value: string) => void;
  onPromoteBriefSlot: (slotId: string, value: string) => void;
  onToggleChecklistItem: (itemId: string) => void;
  onResolveQuestion: (questionId: string, answer: string) => void;
  onReopenQuestion: (questionId: string) => void;
}

const TAB_ITEMS: Array<{
  id: WorkbenchTab;
  label: string;
  icon: typeof ScanSearch;
}> = [
  { id: "audit", label: "Scope Audit", icon: ScanSearch },
  { id: "brief", label: "Editable Brief", icon: FileEdit },
  { id: "checklist", label: "Deliverables", icon: CheckSquare },
  { id: "questions", label: "Client Questions", icon: MessageCircleQuestion },
];

export default function RightPane({
  workspace,
  activeTab,
  onChangeTab,
  auditFilter,
  onChangeFilter,
  focusedAuditId,
  onFocusAuditId,
  onResolveCard,
  onOverrideCardStatus,
  onEditBriefSlot,
  onPromoteBriefSlot,
  onToggleChecklistItem,
  onResolveQuestion,
  onReopenQuestion,
}: RightPaneProps) {
  const counts: Record<WorkbenchTab, number> = {
    audit: workspace.auditCards.length,
    brief: workspace.briefSections.length,
    checklist: workspace.deliverablesChecklist.filter(
      (item) => item.provenance === "confirmed_quote" || item.provenance === "confirmed_edited",
    ).length,
    questions: workspace.clientQuestions.filter((q) => !q.resolved).length,
  };

  return (
    <section className="right-pane" aria-label="BriefReady Workspace">
      <nav className="tabs-bar" role="tablist" aria-label="Workspace tabs">
        {TAB_ITEMS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`tab-btn${isActive ? " tab-btn--active" : ""}`}
              onClick={() => onChangeTab(tab.id)}
            >
              {isActive && (
                <motion.span
                  layoutId="workspace-active-tab"
                  className="tab-active-indicator"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              <Icon size={15} aria-hidden="true" />
              <span>{tab.label}</span>
              <span className="tab-count">{counts[tab.id]}</span>
            </button>
          );
        })}
      </nav>

      <div className="tab-panel" role="tabpanel">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === "audit" && (
              <ScopeAuditTab
                auditCards={workspace.auditCards}
                filter={auditFilter}
                onChangeFilter={onChangeFilter}
                focusedAuditId={focusedAuditId}
                onFocusAuditId={onFocusAuditId}
                onResolveCard={onResolveCard}
                onOverrideStatus={onOverrideCardStatus}
              />
            )}

            {activeTab === "brief" && (
              <EditableBriefTab
                sections={workspace.briefSections}
                onEditSlot={onEditBriefSlot}
                onPromoteSlot={onPromoteBriefSlot}
                onFocusQuote={(auditId) => {
                  onFocusAuditId(auditId);
                  onChangeTab("audit");
                }}
              />
            )}

            {activeTab === "checklist" && (
              <DeliverablesChecklistTab
                items={workspace.deliverablesChecklist}
                onToggleItem={onToggleChecklistItem}
                onJumpToBrief={() => onChangeTab("brief")}
              />
            )}

            {activeTab === "questions" && (
              <ClientQuestionsTab
                questions={workspace.clientQuestions}
                overflowQuestions={workspace.overflowQuestions}
                workspace={workspace}
                onResolveQuestion={onResolveQuestion}
                onReopenQuestion={onReopenQuestion}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
