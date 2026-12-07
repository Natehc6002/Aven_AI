"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  Search,
  Eye,
  Zap,
  Wrench,
  AlertCircle,
  Check,
} from "lucide-react";
import type { ModelInfo } from "@/lib/providers/types";

interface ModelSelectorProps {
  models: ModelInfo[];
  selectedModelId: string;
  onSelectModel: (modelId: string) => void;
  freeMode: boolean;
}

function PricingBadge({ pricing }: { pricing: ModelInfo["pricing"] }) {
  if (pricing === "free") {
    return (
      <span className="px-1.5 py-0.5 text-[9px] font-semibold uppercase rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
        Free
      </span>
    );
  }
  if (pricing === "free-tier") {
    return (
      <span className="px-1.5 py-0.5 text-[9px] font-semibold uppercase rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
        Free Tier
      </span>
    );
  }
  if (pricing === "trial-credit") {
    return (
      <span className="px-1.5 py-0.5 text-[9px] font-semibold uppercase rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
        Trial
      </span>
    );
  }
  return (
    <span className="px-1.5 py-0.5 text-[9px] font-semibold uppercase rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
      Paid
    </span>
  );
}

export function ModelSelector({
  models,
  selectedModelId,
  onSelectModel,
  freeMode,
}: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const currentModel = useMemo(
    () =>
      models.find((m) => m.id === selectedModelId) ||
      models.find((m) => m.modelId === selectedModelId) ||
      models.find((m) => m.available) ||
      models[0],
    [models, selectedModelId],
  );

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = models.filter((m) => {
      if (freeMode && m.pricing === "paid") return false;
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.providerName.toLowerCase().includes(q) ||
        m.modelId.toLowerCase().includes(q)
      );
    });

    // Sort available providers first
    const map = new Map<string, ModelInfo[]>();
    for (const m of filtered) {
      const list = map.get(m.providerName) || [];
      list.push(m);
      map.set(m.providerName, list);
    }

    return Array.from(map.entries()).sort((a, b) => {
      const aAvail = a[1].some((m) => m.available) ? 0 : 1;
      const bAvail = b[1].some((m) => m.available) ? 0 : 1;
      return aAvail - bAvail;
    });
  }, [models, search, freeMode]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 text-slate-800 dark:text-slate-200 transition-all shadow-xs"
      >
        <span className="truncate max-w-[160px] sm:max-w-[220px]">
          {currentModel?.displayName || "Select Model"}
        </span>
        {currentModel && <PricingBadge pricing={currentModel.pricing} />}
        {currentModel?.capabilities.vision && (
          <span title="Supports Vision">
            <Eye className="h-3 w-3 text-sky-400" />
          </span>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 z-50 w-[320px] sm:w-[370px] rounded-xl bg-white dark:bg-[#0e1525] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            {/* Search input */}
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search models or providers..."
                  autoFocus
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Grouped models */}
            <div className="max-h-[360px] overflow-y-auto p-1.5 space-y-2">
              {grouped.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No matching models found.
                </p>
              ) : (
                grouped.map(([providerName, items]) => (
                  <div key={providerName}>
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center justify-between">
                      <span>{providerName}</span>
                      {!items.some((m) => m.available) && (
                        <span className="text-amber-500 font-normal normal-case">
                          Key needed
                        </span>
                      )}
                    </div>
                    <div className="space-y-0.5">
                      {items.map((model) => {
                        const isSelected = currentModel?.id === model.id;
                        return (
                          <button
                            key={model.id}
                            type="button"
                            disabled={!model.available}
                            onClick={() => {
                              onSelectModel(model.id);
                              setOpen(false);
                            }}
                            title={model.unavailableReason || model.pricingNote}
                            className={`w-full px-2.5 py-2 rounded-lg text-left transition-colors flex items-center justify-between gap-2 ${
                              !model.available
                                ? "opacity-45 cursor-not-allowed"
                                : isSelected
                                  ? "bg-indigo-500/15 text-indigo-700 dark:text-sky-300"
                                  : "hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200"
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium truncate">
                                  {model.displayName}
                                </span>
                                <PricingBadge pricing={model.pricing} />
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                                <span>
                                  {Math.round(model.contextWindow / 1000)}k ctx
                                </span>
                                {model.capabilities.vision && (
                                  <span className="inline-flex items-center gap-0.5 text-sky-400">
                                    <Eye className="h-2.5 w-2.5" /> Vision
                                  </span>
                                )}
                                {model.capabilities.streaming && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <Zap className="h-2.5 w-2.5" /> Stream
                                  </span>
                                )}
                                {model.capabilities.toolCalling && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <Wrench className="h-2.5 w-2.5" /> Tools
                                  </span>
                                )}
                              </div>
                            </div>
                            {isSelected ? (
                              <Check className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                            ) : !model.available ? (
                              <AlertCircle className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
