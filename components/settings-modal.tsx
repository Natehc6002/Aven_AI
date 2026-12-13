"use client";

import React, { useState } from "react";
import {
  X,
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Plus,
  Trash2,
  Sliders,
  Volume2,
  Palette,
  Activity,
} from "lucide-react";
import {
  type AvenPreferences,
  DEFAULT_PREFERENCES,
  exportAllChatData,
} from "@/lib/chat-storage";
import type {
  PricingClassification,
  ProviderId,
  ProviderRuntimeStatus,
} from "@/lib/providers/types";
import type { ProviderLatencyStat } from "@/lib/providers/manager";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  providers: ProviderRuntimeStatus[];
  freeMode: boolean;
  latencyStats: ProviderLatencyStat[];
  preferences: AvenPreferences;
  voices: SpeechSynthesisVoice[];
  onUpdatePreferences: (patch: Partial<AvenPreferences>) => void;
  onRefreshRegistry: () => Promise<void>;
  onClearAllChats: () => void;
}

type TabId = "providers" | "chat" | "voice" | "appearance";

export function SettingsModal({
  open,
  onClose,
  providers,
  freeMode,
  latencyStats,
  preferences,
  voices,
  onUpdatePreferences,
  onRefreshRegistry,
  onClearAllChats,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<TabId>("providers");
  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({});
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [baseUrlInputs, setBaseUrlInputs] = useState<Record<string, string>>({});
  const [accountIdInput, setAccountIdInput] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string; latencyMs?: number }>
  >({});

  // Custom provider form
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [customModelId, setCustomModelId] = useState("");
  const [customApiKey, setCustomApiKey] = useState("");
  const [customHeadersText, setCustomHeadersText] = useState("");
  const [customPricing, setCustomPricing] =
    useState<PricingClassification>("free-tier");
  const [customVision, setCustomVision] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  if (!open) return null;

  const toggleFreeMode = async () => {
    setSavingId("freeMode");
    try {
      await fetch("/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ freeMode: !freeMode }),
      });
      await onRefreshRegistry();
    } finally {
      setSavingId(null);
    }
  };

  const saveProvider = async (
    providerId: ProviderId,
    options?: { enabled?: boolean; clearKey?: boolean },
  ) => {
    setSavingId(providerId);
    try {
      if (options?.clearKey) {
        await fetch("/api/providers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "clear_key", providerId }),
        });
      } else {
        const keyVal = keyInputs[providerId];
        const baseVal = baseUrlInputs[providerId];
        await fetch("/api/providers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update_builtin",
            providerId,
            enabled: options?.enabled,
            apiKey: keyVal !== undefined && keyVal.trim() ? keyVal : undefined,
            baseUrl: baseVal !== undefined ? baseVal : undefined,
          }),
        });
        if (keyVal?.trim()) {
          setKeyInputs((prev) => ({ ...prev, [providerId]: "" }));
        }
      }
      await onRefreshRegistry();
    } finally {
      setSavingId(null);
    }
  };

  const testProvider = async (providerId: ProviderId) => {
    setTestingId(providerId);
    try {
      const res = await fetch("/api/providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId,
          apiKey: keyInputs[providerId]?.trim() || undefined,
          baseUrl: baseUrlInputs[providerId]?.trim() || undefined,
        }),
      });
      const data = await res.json();
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          ok: Boolean(data.ok),
          message: data.message || "Test completed.",
          latencyMs: data.latencyMs,
        },
      }));
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: { ok: false, message: "Network error running test." },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleAddCustomProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);

    let parsedHeaders: Record<string, string> | undefined;
    if (customHeadersText.trim()) {
      try {
        parsedHeaders = JSON.parse(customHeadersText);
      } catch {
        setCustomError("Custom headers must be valid JSON.");
        return;
      }
    }

    setSavingId("custom-new");
    try {
      const res = await fetch("/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_custom",
          name: customName,
          baseUrl: customBaseUrl,
          modelId: customModelId,
          apiKey: customApiKey,
          customHeaders: parsedHeaders,
          pricing: customPricing,
          supportsVision: customVision,
          supportsStreaming: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCustomError(data.error || "Failed to add custom provider.");
        return;
      }
      setCustomName("");
      setCustomBaseUrl("");
      setCustomModelId("");
      setCustomApiKey("");
      setCustomHeadersText("");
      setShowCustomForm(false);
      await onRefreshRegistry();
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteCustom = async (customId: string) => {
    setSavingId(customId);
    try {
      await fetch(`/api/providers?id=${encodeURIComponent(customId)}`, {
        method: "DELETE",
      });
      await onRefreshRegistry();
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              AVEN AI Settings
            </h2>
            <p className="text-xs text-slate-500">
              Manage providers, free-only mode, fallback, voice, and data
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex gap-2 overflow-x-auto">
          {(
            [
              { id: "providers", label: "Providers & Keys", icon: KeyRound },
              { id: "chat", label: "Chat & Fallback", icon: Sliders },
              { id: "voice", label: "Voice", icon: Volume2 },
              { id: "appearance", label: "Appearance & Data", icon: Palette },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? "border-indigo-500 text-indigo-600 dark:text-sky-400"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === "providers" && (
            <>
              {/* Free-Only Mode Banner */}
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        FREE MODE: {freeMode ? "ON" : "OFF"}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">
                        {freeMode ? "Protected" : "Paid Allowed"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {freeMode
                        ? "Only zero-charge and free-tier models are enabled. Paid models and paid fallbacks are strictly blocked."
                        : "Paid models may be selected manually. Always verify provider billing before use."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingId === "freeMode"}
                  onClick={toggleFreeMode}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                    freeMode
                      ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                      : "bg-amber-600 hover:bg-amber-500 text-white"
                  }`}
                >
                  {freeMode ? "Turn OFF" : "Turn ON"}
                </button>
              </div>

              {/* Built-in & Custom Providers */}
              <div className="space-y-3">
                {providers.map((p) => {
                  const testRes = testResults[p.id];
                  const isVisible = showKeys[p.id];
                  return (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                              {p.name}
                            </span>
                            {p.hasKey ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="h-3 w-3" />
                                Configured ({p.keyCount}{" "}
                                {p.keyCount === 1 ? "key" : "keys"})
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-slate-200 dark:bg-slate-800 text-slate-500">
                                No key
                              </span>
                            )}
                            {p.requiresPaymentDetails && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-full bg-amber-500/15 text-amber-500">
                                <AlertTriangle className="h-3 w-3" />
                                Billing/Credits
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {p.pricingNote}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => testProvider(p.id)}
                            disabled={testingId === p.id || !p.hasKey}
                            className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1"
                          >
                            {testingId === p.id && (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            )}
                            Test
                          </button>
                          {!p.isCustom && (
                            <button
                              type="button"
                              onClick={() =>
                                saveProvider(p.id, { enabled: !p.enabled })
                              }
                              className={`px-2.5 py-1 text-xs rounded-lg font-medium ${
                                p.enabled
                                  ? "bg-indigo-600 text-white"
                                  : "bg-slate-200 dark:bg-slate-800 text-slate-500"
                              }`}
                            >
                              {p.enabled ? "Enabled" : "Disabled"}
                            </button>
                          )}
                          {p.isCustom && p.customConfig && p.customConfig.id !== "env-custom" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteCustom(p.customConfig!.id)
                              }
                              className="p-1.5 text-slate-400 hover:text-red-500"
                              title="Delete custom provider"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {!p.isCustom && (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-7 relative">
                            <input
                              type={isVisible ? "text" : "password"}
                              value={keyInputs[p.id] ?? ""}
                              onChange={(e) =>
                                setKeyInputs((prev) => ({
                                  ...prev,
                                  [p.id]: e.target.value,
                                }))
                              }
                              placeholder={
                                p.maskedKeys.length > 0
                                  ? `Current: ${p.maskedKeys.join(", ")} (enter new to replace)`
                                  : "Enter API key (comma-separate multiple for rotation)"
                              }
                              className="w-full pr-9 pl-3 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowKeys((prev) => ({
                                  ...prev,
                                  [p.id]: !prev[p.id],
                                }))
                              }
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                            >
                              {isVisible ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          <div className="sm:col-span-5 flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              disabled={savingId === p.id}
                              onClick={() => saveProvider(p.id)}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
                            >
                              {savingId === p.id ? "Saving..." : "Save"}
                            </button>
                            {p.hasKey && (
                              <button
                                type="button"
                                onClick={() =>
                                  saveProvider(p.id, { clearKey: true })
                                }
                                className="px-2.5 py-1.5 text-xs rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {testRes && (
                        <p
                          className={`text-xs ${
                            testRes.ok ? "text-emerald-500" : "text-rose-400"
                          }`}
                        >
                          {testRes.message}
                          {typeof testRes.latencyMs === "number"
                            ? ` (${testRes.latencyMs}ms)`
                            : ""}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add Custom Provider */}
              <div className="pt-2">
                {!showCustomForm ? (
                  <button
                    type="button"
                    onClick={() => setShowCustomForm(true)}
                    className="w-full py-2.5 px-4 rounded-xl border border-dashed border-indigo-500/40 text-indigo-600 dark:text-sky-400 hover:bg-indigo-500/10 text-xs font-medium flex items-center justify-center gap-2"
                  >
                    <Plus className="h-4 w-4" />
                    Add Custom OpenAI-Compatible Provider
                  </button>
                ) : (
                  <form
                    onSubmit={handleAddCustomProvider}
                    className="p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        New Custom Provider
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowCustomForm(false)}
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        required
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="Provider Name (e.g. Local Ollama)"
                        className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      />
                      <input
                        required
                        value={customBaseUrl}
                        onChange={(e) => setCustomBaseUrl(e.target.value)}
                        placeholder="API Base URL (https://.../v1)"
                        className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      />
                      <input
                        required
                        value={customModelId}
                        onChange={(e) => setCustomModelId(e.target.value)}
                        placeholder="Model ID (e.g. llama3.2)"
                        className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      />
                      <input
                        type="password"
                        value={customApiKey}
                        onChange={(e) => setCustomApiKey(e.target.value)}
                        placeholder="API Key (optional for local)"
                        className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select
                        value={customPricing}
                        onChange={(e) =>
                          setCustomPricing(e.target.value as PricingClassification)
                        }
                        className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      >
                        <option value="free">Free ($0)</option>
                        <option value="free-tier">Free Tier</option>
                        <option value="trial-credit">Trial Credit</option>
                        <option value="paid">Paid</option>
                      </select>
                      <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 px-2">
                        <input
                          type="checkbox"
                          checked={customVision}
                          onChange={(e) => setCustomVision(e.target.checked)}
                        />
                        Supports Vision (Images)
                      </label>
                    </div>
                    <input
                      value={customHeadersText}
                      onChange={(e) => setCustomHeadersText(e.target.value)}
                      placeholder='Optional Custom Headers JSON (e.g. {"X-Custom":"val"})'
                      className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono"
                    />
                    {customError && (
                      <p className="text-xs text-rose-400">{customError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={savingId === "custom-new"}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white"
                    >
                      Save Custom Provider
                    </button>
                  </form>
                )}
              </div>
            </>
          )}

          {activeTab === "chat" && (
            <div className="space-y-5">
              {/* Auto Fallback */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Automatic Provider Fallback
                  </p>
                  <p className="text-xs text-slate-500">
                    Automatically switch to the next eligible free model on 503,
                    429, or timeout errors (always informs you).
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.autoFallback}
                  onChange={(e) =>
                    onUpdatePreferences({ autoFallback: e.target.checked })
                  }
                  className="h-4 w-4 accent-indigo-600"
                />
              </div>

              {/* Temperature */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Temperature: {preferences.temperature.toFixed(1)}
                </label>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  value={preferences.temperature}
                  onChange={(e) =>
                    onUpdatePreferences({
                      temperature: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-600"
                />
                <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                  <span>Precise (0.0)</span>
                  <span>Balanced (0.7)</span>
                  <span>Creative (2.0)</span>
                </div>
              </div>

              {/* Context Window */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Conversation Context Window: {preferences.contextWindow} messages
                </label>
                <input
                  type="range"
                  min="6"
                  max="40"
                  step="2"
                  value={preferences.contextWindow}
                  onChange={(e) =>
                    onUpdatePreferences({
                      contextWindow: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full accent-indigo-600"
                />
              </div>

              {/* Custom System Prompt */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Custom System Instructions
                </label>
                <textarea
                  value={preferences.systemPrompt}
                  onChange={(e) =>
                    onUpdatePreferences({ systemPrompt: e.target.value })
                  }
                  rows={3}
                  placeholder="Optional instructions applied to all conversations..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* Latency Stats */}
              {latencyStats.length > 0 && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <Activity className="h-3.5 w-3.5 text-sky-400" />
                    Provider Latency Statistics (Session)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-1.5">Provider</th>
                          <th className="py-1.5">Success</th>
                          <th className="py-1.5">Avg TTFT</th>
                          <th className="py-1.5">Avg Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {latencyStats.map((st) => {
                          const rate =
                            st.requests > 0
                              ? Math.round((st.successes / st.requests) * 100)
                              : 100;
                          return (
                            <tr
                              key={st.provider}
                              className="border-b border-slate-100 dark:border-slate-800/50"
                            >
                              <td className="py-1.5 font-medium">{st.provider}</td>
                              <td className="py-1.5">
                                {st.successes}/{st.requests} ({rate}%)
                              </td>
                              <td className="py-1.5">{st.avgFirstTokenMs}ms</td>
                              <td className="py-1.5">{st.avgTotalMs}ms</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "voice" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Speech Voice
                </label>
                <select
                  value={preferences.voiceName}
                  onChange={(e) =>
                    onUpdatePreferences({ voiceName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <option value="">System Default Voice</option>
                  {voices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Playback Speed: {preferences.voiceRate.toFixed(2)}x
                </label>
                <input
                  type="range"
                  min="0.75"
                  max="2"
                  step="0.05"
                  value={preferences.voiceRate}
                  onChange={(e) =>
                    onUpdatePreferences({
                      voiceRate: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-600"
                />
              </div>

              <label className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Auto-Read AI Responses
                  </p>
                  <p className="text-xs text-slate-500">
                    Automatically speak new AI responses when finished.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.autoReadResponses}
                  onChange={(e) =>
                    onUpdatePreferences({ autoReadResponses: e.target.checked })
                  }
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>

              <label className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Continuous Voice Conversation
                  </p>
                  <p className="text-xs text-slate-500">
                    Automatically re-activate microphone after spoken response
                    ends.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.continuousVoice}
                  onChange={(e) =>
                    onUpdatePreferences({ continuousVoice: e.target.checked })
                  }
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>
            </div>
          )}

          {activeTab === "appearance" && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Theme
                  </p>
                  <p className="text-xs text-slate-500">
                    Dark theme is enabled by default for AVEN AI.
                  </p>
                </div>
                <div className="flex gap-2">
                  {(["dark", "light"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onUpdatePreferences({ theme: t })}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize ${
                        preferences.theme === t
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Export All Conversations
                  </p>
                  <p className="text-xs text-slate-500">
                    Download a JSON backup of all saved conversations and metadata.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const json = exportAllChatData();
                    const blob = new Blob([json], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `aven-ai-backup-${Date.now()}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shrink-0"
                >
                  Export JSON
                </button>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Reset Preferences
                  </p>
                  <p className="text-xs text-slate-500">
                    Restore routing, temperature, theme, and voice settings to defaults.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdatePreferences(DEFAULT_PREFERENCES)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 shrink-0"
                >
                  Reset Defaults
                </button>
              </div>

              <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Delete All Chat History
                  </p>
                  <p className="text-xs text-slate-500">
                    Permanently remove all saved conversations from this browser.
                  </p>
                </div>
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 hover:bg-rose-500 text-white shrink-0"
                  >
                    Delete All
                  </button>
                ) : (
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-200 dark:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllChats();
                        setConfirmClear(false);
                        onClose();
                      }}
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-rose-600 text-white font-semibold"
                    >
                      Confirm
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
