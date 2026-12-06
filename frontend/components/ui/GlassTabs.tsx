"use client";

import React, { useId, useRef, useState } from "react";

export interface GlassTabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  panel?: React.ReactNode;
}

interface GlassTabsProps {
  tabs: GlassTabItem[];
  ariaLabel: string;
  activeId?: string;
  defaultTabId?: string;
  onTabChange?: (id: string) => void;
  idPrefix?: string;
  className?: string;
  panelClassName?: string;
}

export function GlassTabs({
  tabs,
  ariaLabel,
  activeId,
  defaultTabId,
  onTabChange,
  idPrefix,
  className = "",
  panelClassName = "mt-4",
}: GlassTabsProps) {
  const autoId = useId();
  const baseId = idPrefix || autoId;
  const [internalId, setInternalId] = useState<string>(() => defaultTabId || tabs[0]?.id || "");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const currentId = activeId ?? internalId;
  const rawIndex = tabs.findIndex((t) => t.id === currentId);
  const activeIndex = rawIndex >= 0 ? rawIndex : 0;

  const selectByIndex = (nextIndex: number, moveFocus: boolean) => {
    const target = tabs[nextIndex];
    if (!target) return;
    if (activeId === undefined) {
      setInternalId(target.id);
    }
    onTabChange?.(target.id);
    if (moveFocus) {
      tabRefs.current[nextIndex]?.focus();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (tabs.length === 0) return;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      selectByIndex(nextIndex, true);
    }
  };

  const hasPanels = tabs.some((t) => t.panel !== undefined);

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        style={{ gridTemplateColumns: `repeat(${Math.max(1, tabs.length)}, minmax(0, 1fr))` }}
        className="cs-glass-track relative grid w-full items-center rounded-full p-1"
      >
        {tabs.length > 0 && (
          <div
            aria-hidden="true"
            className="cs-glass-lens pointer-events-none absolute bottom-1 left-1 top-1 rounded-full"
            style={{
              width: `calc((100% - 8px) / ${tabs.length})`,
              transform: `translateX(calc(${activeIndex} * 100%))`,
            }}
          />
        )}

        {tabs.map((tab, idx) => {
          const isSelected = idx === activeIndex;
          const tabId = `${baseId}-tab-${tab.id}`;
          const panelId = `${baseId}-panel-${tab.id}`;

          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={panelId}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => selectByIndex(idx, false)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`button-sm relative z-10 flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-full px-3 py-2 text-center transition-colors duration-200 ${
                isSelected
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.icon}
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {hasPanels &&
        tabs.map((tab, idx) => {
          const isSelected = idx === activeIndex;
          const tabId = `${baseId}-tab-${tab.id}`;
          const panelId = `${baseId}-panel-${tab.id}`;
          return (
            <div
              key={tab.id}
              id={panelId}
              role="tabpanel"
              aria-labelledby={tabId}
              hidden={!isSelected}
              className={panelClassName}
            >
              {isSelected ? tab.panel : null}
            </div>
          );
        })}
    </div>
  );
}
