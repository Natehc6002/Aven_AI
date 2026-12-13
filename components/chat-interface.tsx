"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Send,
  Square,
  Loader2,
  Sparkles,
  PanelLeft,
  Copy,
  Check,
  Download,
  Pencil,
  RotateCcw,
  X,
  Settings,
  Paperclip,
  Mic,
  MicOff,
  Volume2,
  Pause,
  Play,
  ThumbsUp,
  ThumbsDown,
  FileText,
  AlertTriangle,
  ShieldCheck,
  Info,
  Menu,
  AudioLines,
  ExternalLink,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { AvenLogo } from "@/components/aven-logo";
import { ChatSidebar } from "@/components/chat-sidebar";
import { ModelSelector } from "@/components/model-selector";
import { SettingsModal } from "@/components/settings-modal";
import { VoiceModal } from "@/components/voice-modal";
import { CodeBlock } from "@/components/mermaid";
import {
  type AvenPreferences,
  type ChatMessage,
  type ChatSession,
  type MessageAttachmentSummary,
  clearAllChatData,
  DEFAULT_PREFERENCES,
  deleteSessionMessages,
  extractTitleFromMessages,
  generateId,
  getActiveSessionId,
  loadMessages,
  loadPreferences,
  loadSessions,
  saveMessages,
  savePreferences,
  saveSessions,
  setActiveSessionId,
} from "@/lib/chat-storage";
import type {
  ImageAttachmentInput,
  ModelInfo,
  ProviderRuntimeStatus,
} from "@/lib/providers/types";
import type { ProviderLatencyStat } from "@/lib/providers/manager";
import type { DocumentSummary } from "@/lib/rag";
import type { SearchResult } from "@/lib/search";
import { useVoiceInput, useVoiceOutput } from "@/lib/use-voice";

const SUGGESTED_PROMPTS = [
  {
    title: "Explore Knowledge Base",
    prompt: "Give me an overview of the topics in your knowledge base.",
  },
  {
    title: "Write & Explain Code",
    prompt:
      "Write a clean TypeScript utility for debouncing async search requests and explain how it works.",
  },
  {
    title: "Create a Diagram",
    prompt:
      "Draw a Mermaid architecture diagram showing an API gateway, cache, and database.",
  },
  {
    title: "Summarize & Analyze",
    prompt: "What can you help me analyze from PDFs, spreadsheets, or images?",
  },
];

const ACCEPTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const ACCEPTED_DOC_EXTS = [".pdf", ".txt", ".md", ".docx", ".csv", ".xlsx", ".xls"];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function ChatInterface() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSession] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isImproving, setIsImproving] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [streamingMeta, setStreamingMeta] = useState<{
    modelName?: string;
    providerName?: string;
    fallbackUsed?: boolean;
    fallbackFrom?: string;
    fallbackReason?: string;
  } | null>(null);

  const [preferences, setPreferences] =
    useState<AvenPreferences>(DEFAULT_PREFERENCES);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [providers, setProviders] = useState<ProviderRuntimeStatus[]>([]);
  const [freeMode, setFreeMode] = useState(true);
  const [latencyStats, setLatencyStats] = useState<ProviderLatencyStat[]>([]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceLastUserText, setVoiceLastUserText] = useState("");
  const [voiceLastAiText, setVoiceLastAiText] = useState("");
  const [isHydrated, setIsHydrated] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Attachments
  const [pendingImages, setPendingImages] = useState<ImageAttachmentInput[]>([]);
  const [sessionDocs, setSessionDocs] = useState<DocumentSummary[]>([]);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const editInputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const refreshRegistry = useCallback(async () => {
    try {
      const res = await fetch("/api/models");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.models)) setModels(data.models);
      if (Array.isArray(data.providers)) setProviders(data.providers);
      if (typeof data.freeMode === "boolean") setFreeMode(data.freeMode);
      if (Array.isArray(data.latencyStats)) setLatencyStats(data.latencyStats);
    } catch (err) {
      console.error("Failed to fetch model registry:", err);
    }
  }, []);

  const loadDocsForSession = useCallback(async (sessionId: string) => {
    try {
      const res = await fetch(
        `/api/documents?sessionId=${encodeURIComponent(sessionId)}`,
      );
      if (!res.ok) return;
      const data = await res.json();
      setSessionDocs(Array.isArray(data.documents) ? data.documents : []);
    } catch {
      setSessionDocs([]);
    }
  }, []);

  // Initial mount
  useEffect(() => {
    const prefs = loadPreferences();
    setPreferences(prefs);

    const loadedSessions = loadSessions();
    const savedActive = getActiveSessionId();

    if (loadedSessions.length === 0) {
      const newSession: ChatSession = {
        id: generateId(),
        title: "New Chat",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setSessions([newSession]);
      setActiveSession(newSession.id);
      setActiveSessionId(newSession.id);
      saveSessions([newSession]);
      setMessages([]);
      loadDocsForSession(newSession.id);
    } else {
      setSessions(loadedSessions);
      const activeId =
        savedActive && loadedSessions.some((s) => s.id === savedActive)
          ? savedActive
          : loadedSessions[0].id;
      setActiveSession(activeId);
      setMessages(loadMessages(activeId));
      loadDocsForSession(activeId);
    }

    setIsHydrated(true);
    refreshRegistry();
  }, [loadDocsForSession, refreshRegistry]);

  // Apply theme class to <html>
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (preferences.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [preferences.theme]);

  // Save messages & update session title
  useEffect(() => {
    if (!isHydrated || !activeSessionId) return;
    saveMessages(activeSessionId, messages);
    const derived = extractTitleFromMessages(messages);
    setSessions((prev) => {
      const updated = prev.map((s) => {
        if (s.id !== activeSessionId) return s;
        const nextTitle =
          s.title === "New Chat" && derived !== "New Chat" ? derived : s.title;
        return { ...s, title: nextTitle, updatedAt: new Date().toISOString() };
      });
      saveSessions(updated);
      return updated;
    });
  }, [messages, isHydrated, activeSessionId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 160)}px`;
    }
  }, [input]);

  const updatePreferences = useCallback((patch: Partial<AvenPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  }, []);

  const voiceOutput = useVoiceOutput({
    voiceName: preferences.voiceName,
    rate: preferences.voiceRate,
    onSpeechEnd: () => {
      if (voiceModalOpen && !voiceMuted && voiceInput.supported) {
        setVoiceLastUserText("");
        setTimeout(() => voiceInput.startRecording(false), 120);
      } else if (preferences.continuousVoice && voiceInput.supported) {
        voiceInput.startRecording(true);
      }
    },
  });

  const sendMessageRef = useRef<(textOverride?: string) => Promise<void>>(
    async () => {},
  );

  // Voice hooks
  const voiceInput = useVoiceInput({
    onTranscript: (chunk) => {
      if (!voiceModalOpen) {
        setInput((prev) => (prev ? `${prev.trimEnd()} ${chunk}` : chunk));
      }
    },
    onFinalUtterance: (utterance) => {
      if (!voiceModalOpen || voiceMuted || isLoading) return;
      // Voice interruption: immediately cancel AI speech & discard buffered recognition
      voiceOutput.stop();
      voiceInput.abortRecording();
      setVoiceLastAiText("");
      setVoiceLastUserText(utterance);
      sendMessageRef.current(utterance);
    },
  });

  // Sync keepAlive flag for VoiceModal without triggering restart loops
  useEffect(() => {
    voiceInput.setKeepAlive(
      voiceModalOpen &&
        !voiceMuted &&
        !isLoading &&
        !voiceOutput.speakingMessageId,
    );
  }, [
    voiceModalOpen,
    voiceMuted,
    isLoading,
    voiceOutput.speakingMessageId,
    voiceInput.setKeepAlive,
  ]);

  const createNewChatRef = useRef<() => void>(() => {});

  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (settingsOpen) setSettingsOpen(false);
        if (editingMessageId) setEditingMessageId(null);
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        createNewChatRef.current();
      }
    };
    window.addEventListener("keydown", handleGlobalKeys);
    return () => window.removeEventListener("keydown", handleGlobalKeys);
  }, [settingsOpen, editingMessageId]);

  const currentModel = useMemo(
    () =>
      models.find((m) => m.id === preferences.selectedModel) ||
      models.find((m) => m.modelId === preferences.selectedModel) ||
      models.find((m) => m.available) ||
      models[0],
    [models, preferences.selectedModel],
  );

  const visionUnsupportedWarning = useMemo(() => {
    if (pendingImages.length === 0 || !currentModel) return null;
    if (currentModel.capabilities.vision) return null;
    const visionModels = models
      .filter((m) => m.available && m.capabilities.vision)
      .slice(0, 3)
      .map((m) => m.displayName);
    return `${currentModel.displayName} is text-only and cannot inspect images.${
      visionModels.length > 0
        ? ` Switch to a vision model like ${visionModels.join(", ")}.`
        : " Please select a vision-capable model."
    }`;
  }, [pendingImages.length, currentModel, models]);

  // Session management
  const createNewChat = () => {
    const newSession: ChatSession = {
      id: generateId(),
      title: "New Chat",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const updated = [newSession, ...sessions];
    setSessions(updated);
    saveSessions(updated);
    setActiveSession(newSession.id);
    setActiveSessionId(newSession.id);
    setMessages([]);
    setPendingImages([]);
    setSessionDocs([]);
    setErrorBanner(null);
    setSidebarOpen(false);
  };

  createNewChatRef.current = createNewChat;

  const selectSession = (sessionId: string) => {
    if (sessionId === activeSessionId) return;
    setActiveSession(sessionId);
    setActiveSessionId(sessionId);
    setMessages(loadMessages(sessionId));
    setPendingImages([]);
    setErrorBanner(null);
    setSidebarOpen(false);
    loadDocsForSession(sessionId);
  };

  const renameSession = (sessionId: string, title: string) => {
    setSessions((prev) => {
      const updated = prev.map((s) =>
        s.id === sessionId ? { ...s, title } : s,
      );
      saveSessions(updated);
      return updated;
    });
  };

  const deleteSession = (sessionId: string) => {
    deleteSessionMessages(sessionId);
    const updated = sessions.filter((s) => s.id !== sessionId);
    setSessions(updated);
    saveSessions(updated);
    if (sessionId === activeSessionId) {
      if (updated.length > 0) selectSession(updated[0].id);
      else createNewChat();
    }
  };

  const handleClearAllChats = () => {
    clearAllChatData();
    const newSession: ChatSession = {
      id: generateId(),
      title: "New Chat",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setSessions([newSession]);
    saveSessions([newSession]);
    setActiveSession(newSession.id);
    setActiveSessionId(newSession.id);
    setMessages([]);
    setSessionDocs([]);
  };

  // File & Image upload handling
  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0 || !activeSessionId) return;
    setErrorBanner(null);

    for (const file of files) {
      if (ACCEPTED_IMAGE_TYPES.has(file.type)) {
        if (file.size > 8 * 1024 * 1024) {
          setErrorBanner(`Image "${file.name}" exceeds the 8 MB limit.`);
          continue;
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Failed to read image."));
          reader.readAsDataURL(file);
        });
        setPendingImages((prev) => [
          ...prev,
          { name: file.name, mimeType: file.type, dataUrl },
        ]);
        continue;
      }

      const ext = "." + (file.name.split(".").pop()?.toLowerCase() || "");
      if (!ACCEPTED_DOC_EXTS.includes(ext)) {
        setErrorBanner(
          `Unsupported file "${file.name}". Supported: PDF, TXT, MD, DOCX, CSV, XLSX, PNG, JPG, WEBP.`,
        );
        continue;
      }

      setIsUploadingDoc(true);
      try {
        const formData = new FormData();
        formData.append("sessionId", activeSessionId);
        formData.append("file", file);
        const res = await fetch("/api/documents", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorBanner(data.error || `Failed to process "${file.name}".`);
        } else if (data.document) {
          setSessionDocs((prev) => [...prev, data.document]);
        }
      } catch {
        setErrorBanner(`Failed to upload "${file.name}".`);
      } finally {
        setIsUploadingDoc(false);
      }
    }
  };

  const removeSessionDoc = async (docId: string) => {
    if (!activeSessionId) return;
    try {
      const res = await fetch(
        `/api/documents?sessionId=${encodeURIComponent(activeSessionId)}&docId=${encodeURIComponent(docId)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        const data = await res.json();
        setSessionDocs(Array.isArray(data.documents) ? data.documents : []);
      }
    } catch {
      // Ignore
    }
  };

  // Stop generation
  const stopGeneration = () => {
    abortControllerRef.current?.abort();
  };

  // Streaming helper
  const streamChat = async (options: {
    userText: string;
    history: ChatMessage[];
    images?: ImageAttachmentInput[];
  }) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const response = await fetch("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        message: options.userText,
        model: currentModel?.id || preferences.selectedModel,
        routingMode: preferences.routingMode,
        voiceMode: voiceModalOpen,
        temperature: preferences.temperature,
        customSystemPrompt: preferences.systemPrompt,
        autoFallback: preferences.autoFallback,
        contextWindow: preferences.contextWindow,
        sessionId: activeSessionId,
        images: options.images,
        messages: options.history.map((m) => ({
          role: m.role,
          content: m.content,
          images: m.images,
        })),
      }),
    });

    if (!response.ok) {
      let errMsg = `Request failed (${response.status})`;
      try {
        const errData = await response.json();
        if (errData?.error) errMsg = errData.error;
      } catch {
        // ignore
      }
      throw new Error(errMsg);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("Response stream unavailable.");

    const decoder = new TextDecoder();
    let buffer = "";
    let accumulated = "";
    type StreamMeta = {
      provider?: string;
      providerName?: string;
      model?: string;
      modelName?: string;
      routingMode?: "auto" | "manual" | "preferred";
      taskType?: ChatMessage["taskType"];
      routingReason?: string;
      selectionTimeMs?: number;
      fallbackUsed?: boolean;
      fallbackFrom?: string;
      fallbackReason?: string;
    };
    let finalMeta: StreamMeta | null = null;
    let finalMetrics: ChatMessage["metrics"] | undefined;
    let finalVerification: ChatMessage["verification"] | undefined;
    let finalSources: SearchResult[] | undefined;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6).trim();
        if (data === "[DONE]") continue;

        let parsed: {
          type?: string;
          meta?: StreamMeta;
          content?: string;
          error?: string;
          firstTokenMs?: number;
          totalMs?: number;
          tokensPerSecond?: number;
          verification?: ChatMessage["verification"] & {
            verificationTimeMs?: number;
          };
          sources?: SearchResult[];
        } | null = null;

        try {
          parsed = JSON.parse(data);
        } catch {
          continue;
        }

        if (parsed?.error) throw new Error(parsed.error);
        if (parsed?.type === "meta" && parsed.meta) {
          finalMeta = parsed.meta;
          setStreamingMeta(parsed.meta);
        } else if (parsed?.type === "metrics") {
          finalMetrics = {
            firstTokenMs: parsed.firstTokenMs,
            totalMs: parsed.totalMs,
            tokensPerSecond: parsed.tokensPerSecond,
            selectionTimeMs: finalMeta?.selectionTimeMs,
            verificationTimeMs: parsed.verification?.verificationTimeMs,
          };
          if (parsed.verification) finalVerification = parsed.verification;
          if (Array.isArray(parsed.sources) && parsed.sources.length > 0) {
            finalSources = parsed.sources;
          }
        } else if (parsed?.content) {
          accumulated += parsed.content;
          setStreamingContent(accumulated);
          if (voiceModalOpen) setVoiceLastAiText(accumulated);
        }
      }
    }

    return {
      content: accumulated.trim(),
      meta: finalMeta,
      metrics: finalMetrics,
      verification: finalVerification,
      sources: finalSources,
    };
  };

  const runAssistantTurn = async (
    userText: string,
    updatedHistory: ChatMessage[],
    images?: ImageAttachmentInput[],
  ) => {
    setIsLoading(true);
    setStreamingContent("");
    setStreamingMeta(null);
    setErrorBanner(null);
    if (voiceModalOpen) {
      setVoiceLastAiText("");
    }

    const assistantId = generateId();

    try {
      const result = await streamChat({
        userText,
        history: updatedHistory,
        images,
      });

      if (!result.content) {
        throw new Error("Empty response received from AI provider.");
      }

      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: result.content,
        timestamp: new Date().toISOString(),
        modelId: result.meta?.model,
        modelName: result.meta?.modelName || currentModel?.displayName,
        providerName: result.meta?.providerName || currentModel?.providerName,
        routingMode: result.meta?.routingMode,
        taskType: result.meta?.taskType,
        routingReason: result.meta?.routingReason,
        fallbackUsed: result.meta?.fallbackUsed,
        fallbackFrom: result.meta?.fallbackFrom,
        fallbackReason: result.meta?.fallbackReason,
        verification: result.verification,
        sources: result.sources,
        metrics: result.metrics,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      refreshRegistry();

      if (
        (voiceModalOpen || preferences.autoReadResponses) &&
        voiceOutput.supported
      ) {
        setVoiceLastAiText(result.content);
        voiceOutput.speak(assistantId, result.content);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        // Keep whatever was streamed so far if user clicked Stop
        setStreamingContent((partial) => {
          if (partial.trim()) {
            setMessages((prev) => [
              ...prev,
              {
                id: assistantId,
                role: "assistant",
                content: partial.trim() + "\n\n*[Generation stopped]*",
                timestamp: new Date().toISOString(),
                modelName: currentModel?.displayName,
                providerName: currentModel?.providerName,
              },
            ]);
          }
          return "";
        });
      } else {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Failed to generate a response. Please try again.";
        setErrorBanner(msg);
      }
    } finally {
      setIsLoading(false);
      setStreamingContent("");
      setStreamingMeta(null);
      abortControllerRef.current = null;
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if ((!text && pendingImages.length === 0) || isLoading) return;

    if (voiceInput.isRecording) voiceInput.stopRecording();

    const attachmentsSummary: MessageAttachmentSummary[] = [
      ...pendingImages.map((img) => ({
        name: img.name,
        type: "image" as const,
      })),
      ...sessionDocs.map((d) => ({
        name: d.fileName,
        type: "document" as const,
        sizeBytes: d.sizeBytes,
        chunkCount: d.chunkCount,
      })),
    ];

    const imagesToSend = pendingImages.length > 0 ? [...pendingImages] : undefined;

    const userMsg: ChatMessage = {
      id: generateId(),
      role: "user",
      content: text || "Please analyze the attached image(s).",
      timestamp: new Date().toISOString(),
      images: imagesToSend,
      attachments:
        attachmentsSummary.length > 0 ? attachmentsSummary : undefined,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInput("");
    setPendingImages([]);

    await runAssistantTurn(userMsg.content, nextHistory, imagesToSend);
  };

  sendMessageRef.current = sendMessage;

  const saveEdit = async (messageId: string) => {
    if (!editingContent.trim() || isLoading) return;
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;

    const prior = messages.slice(0, idx);
    const edited: ChatMessage = {
      ...messages[idx],
      id: generateId(),
      content: editingContent.trim(),
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...prior, edited];
    setMessages(nextHistory);
    setEditingMessageId(null);
    setEditingContent("");

    await runAssistantTurn(edited.content, nextHistory, edited.images);
  };

  const regenerateResponse = async (userMessageId: string) => {
    if (isLoading) return;
    const idx = messages.findIndex((m) => m.id === userMessageId);
    if (idx === -1 || messages[idx].role !== "user") return;

    const nextHistory = messages.slice(0, idx + 1);
    setMessages(nextHistory);
    await runAssistantTurn(
      messages[idx].content,
      nextHistory,
      messages[idx].images,
    );
  };

  const improvePrompt = async () => {
    if (!input.trim() || isImproving || isLoading) return;
    setIsImproving(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: currentModel?.id || preferences.selectedModel,
          autoFallback: preferences.autoFallback,
          message: `Improve this prompt to be clearer and more effective. Return ONLY the improved prompt text:\n\n${input}`,
        }),
      });
      const data = await res.json();
      if (res.ok && data.response) {
        setInput(data.response.trim());
        inputRef.current?.focus();
      }
    } finally {
      setIsImproving(false);
    }
  };

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const setFeedback = (messageId: string, vote: "up" | "down") => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, feedback: m.feedback === vote ? undefined : vote }
          : m,
      ),
    );
  };

  const exportChat = () => {
    const session = sessions.find((s) => s.id === activeSessionId);
    const title = session?.title || "AVEN AI Chat";
    let md = `# ${title}\n\n*Exported from AVEN AI on ${new Date().toLocaleDateString()}*\n\n---\n\n`;
    for (const m of messages) {
      md += `## ${m.role === "user" ? "User" : `AVEN AI (${m.modelName || "Assistant"})`}\n\n${m.content}\n\n`;
    }
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="flex h-full w-full relative"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          processFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Drag & drop overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-indigo-950/70 backdrop-blur-xs border-2 border-dashed border-sky-400 flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-2xl bg-slate-900/90 text-center">
            <Paperclip className="h-8 w-8 text-sky-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-white">
              Drop files or images to attach
            </p>
            <p className="text-xs text-slate-400 mt-1">
              PDF, DOCX, TXT, CSV, XLSX, PNG, JPG, WEBP
            </p>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <ChatSidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        onNewChat={createNewChat}
        onSelectSession={selectSession}
        onRenameSession={renameSession}
        onDeleteSession={deleteSession}
        onOpenSettings={() => setSettingsOpen(true)}
        isOpen={sidebarOpen}
        isCollapsed={sidebarCollapsed}
        onToggle={() => setSidebarOpen((o) => !o)}
        onCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      {/* Main Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        {/* Top Bar */}
        <header className="relative z-30 px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2 bg-white/95 dark:bg-[#080d18]/95 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white shrink-0"
              title="Open sidebar"
            >
              <Menu className="h-4 w-4" />
            </Button>
            {sidebarCollapsed && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSidebarCollapsed(false)}
                className="hidden lg:flex h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white shrink-0"
                title="Expand sidebar"
              >
                <PanelLeft className="h-4 w-4" />
              </Button>
            )}
            <div className={sidebarCollapsed ? "hidden sm:block" : "hidden"}>
              <AvenLogo size={24} />
            </div>
            <ModelSelector
              models={models}
              routingMode={preferences.routingMode}
              selectedModelId={preferences.selectedModel}
              onChangeRoutingMode={(mode) =>
                updatePreferences({ routingMode: mode })
              }
              onSelectModel={(id) => updatePreferences({ selectedModel: id })}
              freeMode={freeMode}
            />
          </div>

          <div className="flex items-center gap-2">
            {freeMode && (
              <span
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                title="Free-Only Mode is ON"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Free Mode
              </span>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={exportChat}
              disabled={messages.length === 0}
              className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              title="Export chat as Markdown"
            >
              <Download className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSettingsOpen(true)}
              className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              title="Settings & Providers"
            >
              <Settings className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          {messages.length === 0 && !isLoading ? (
            /* Welcome Screen */
            <div className="h-full max-w-2xl mx-auto flex flex-col items-center justify-center text-center px-4">
              <div className="mb-4">
                <AvenLogo size={52} showText={false} />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-sky-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
                Welcome to AVEN AI
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-md">
                Fast, multi-provider AI assistant with automatic free-model
                fallback, document RAG, vision, and voice chat.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full mt-8">
                {SUGGESTED_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => sendMessage(item.prompt)}
                    className="p-3.5 rounded-xl text-left glass-card hover:border-indigo-500/40 transition-all group"
                  >
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-indigo-500 dark:group-hover:text-sky-400">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg, index) => (
                <div key={msg.id} className="animate-fadeIn">
                  {msg.role === "user" ? (
                    <div className="flex flex-col items-end group">
                      {editingMessageId === msg.id ? (
                        <div className="w-full max-w-xl">
                          <textarea
                            ref={editInputRef}
                            value={editingContent}
                            onChange={(e) => setEditingContent(e.target.value)}
                            rows={3}
                            className="w-full px-4 py-3 text-sm rounded-2xl bg-white dark:bg-slate-900 border border-indigo-500 focus:outline-none resize-none"
                          />
                          <div className="flex justify-end gap-2 mt-2">
                            <button
                              type="button"
                              onClick={() => setEditingMessageId(null)}
                              className="px-3 py-1 text-xs rounded-lg bg-slate-200 dark:bg-slate-800"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEdit(msg.id)}
                              className="px-3 py-1 text-xs rounded-lg bg-indigo-600 text-white"
                            >
                              Save &amp; Resend
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {msg.images && msg.images.length > 0 && (
                            <div className="flex flex-wrap gap-2 mb-2 justify-end">
                              {msg.images.map((img, i) => (
                                <img
                                  key={i}
                                  src={img.dataUrl}
                                  alt={img.name}
                                  className="h-24 w-24 object-cover rounded-xl border border-slate-700"
                                />
                              ))}
                            </div>
                          )}
                          <div className="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed bg-indigo-600 text-white shadow-sm whitespace-pre-wrap break-words">
                            {msg.content}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <span className="text-[10px] text-slate-400">
                              {formatTime(msg.timestamp)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessageId(msg.id);
                                setEditingContent(msg.content);
                              }}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                              title="Edit & resend"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(msg.content, msg.id)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                              title="Copy"
                            >
                              {copiedId === msg.id ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                            {index < messages.length - 1 && (
                              <button
                                type="button"
                                onClick={() => regenerateResponse(msg.id)}
                                disabled={isLoading}
                                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                                title="Regenerate response"
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="group space-y-1.5">
                      {/* Attribution & Fallback Notice */}
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <AvenLogo size={18} showText={false} />
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          AVEN AI
                        </span>
                        {msg.modelName && (
                          <span
                            className="px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[10px]"
                            title={msg.routingReason || undefined}
                          >
                            {msg.modelName}
                            {msg.providerName ? ` · ${msg.providerName}` : ""}
                          </span>
                        )}
                        {msg.routingMode && (
                          <span
                            className="px-1.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 dark:text-sky-400 text-[9px] uppercase font-medium"
                            title={msg.routingReason || `Routing: ${msg.routingMode}`}
                          >
                            {msg.routingMode}
                          </span>
                        )}
                        {msg.fallbackUsed && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px]"
                            title={msg.fallbackReason}
                          >
                            <Info className="h-2.5 w-2.5" />
                            Fallback from {msg.fallbackFrom}
                          </span>
                        )}
                        {msg.metrics?.totalMs && (
                          <span className="text-[10px] text-slate-400">
                            {msg.metrics.firstTokenMs}ms TTFT ·{" "}
                            {msg.metrics.tokensPerSecond} tok/s
                          </span>
                        )}
                        {msg.verification && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-medium ${
                              msg.verification.confidence === "high"
                                ? "bg-emerald-500/10 text-emerald-500"
                                : msg.verification.confidence === "medium"
                                  ? "bg-amber-500/10 text-amber-500"
                                  : "bg-rose-500/10 text-rose-500"
                            }`}
                            title={
                              msg.verification.issues.length > 0
                                ? msg.verification.issues.join("; ")
                                : "Answer verification passed"
                            }
                          >
                            {msg.verification.confidence === "high"
                              ? "Verified"
                              : msg.verification.confidence === "medium"
                                ? "Unverified Source"
                                : "Needs Review"}
                          </span>
                        )}
                      </div>

                      {/* Assistant Content */}
                      <div className="glass-card rounded-2xl px-4 py-3.5 text-sm leading-relaxed prose prose-slate dark:prose-invert prose-sm max-w-none overflow-x-auto prose-pre:bg-transparent prose-pre:p-0 prose-pre:border-0 break-words">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            code: CodeBlock as never,
                            table: ({ children }) => (
                              <div className="overflow-x-auto my-3">
                                <table>{children}</table>
                              </div>
                            ),
                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>

                        {msg.sources && msg.sources.length > 0 && (
                          <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 not-prose">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                              Sources
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.sources.map((src, sIdx) => (
                                <a
                                  key={sIdx}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-indigo-500/15 text-[11px] text-sky-600 dark:text-sky-400 border border-slate-200 dark:border-slate-700"
                                >
                                  <span className="truncate max-w-[180px]">
                                    {src.title}
                                  </span>
                                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Assistant Action Bar */}
                      <div className="flex items-center gap-1.5 pl-1 opacity-70 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => copyToClipboard(msg.content, msg.id)}
                          className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          title="Copy response"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>

                        {voiceOutput.supported && (
                          <>
                            {voiceOutput.speakingMessageId === msg.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={voiceOutput.pauseOrResume}
                                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-sky-400"
                                  title={
                                    voiceOutput.isPaused ? "Resume" : "Pause"
                                  }
                                >
                                  {voiceOutput.isPaused ? (
                                    <Play className="h-3.5 w-3.5" />
                                  ) : (
                                    <Pause className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={voiceOutput.stop}
                                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-rose-400"
                                  title="Stop speech"
                                >
                                  <Square className="h-3 w-3" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  voiceOutput.speak(msg.id, msg.content)
                                }
                                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                title="Read aloud"
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </>
                        )}

                        {index > 0 && messages[index - 1]?.role === "user" && (
                          <button
                            type="button"
                            onClick={() =>
                              regenerateResponse(messages[index - 1].id)
                            }
                            disabled={isLoading}
                            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            title="Regenerate"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setFeedback(msg.id, "up")}
                          className={`p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 ${
                            msg.feedback === "up"
                              ? "text-emerald-500"
                              : "text-slate-400"
                          }`}
                          title="Helpful"
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setFeedback(msg.id, "down")}
                          className={`p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 ${
                            msg.feedback === "down"
                              ? "text-rose-500"
                              : "text-slate-400"
                          }`}
                          title="Not helpful"
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </button>

                        <span className="text-[10px] text-slate-400 ml-1">
                          {formatTime(msg.timestamp)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* Active Streaming Bubble */}
              {isLoading && (
                <div className="space-y-1.5 animate-fadeIn">
                  <div className="flex items-center gap-2 text-[11px]">
                    <AvenLogo size={18} showText={false} />
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      AVEN AI
                    </span>
                    {streamingMeta?.modelName && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[10px]">
                        {streamingMeta.modelName} · {streamingMeta.providerName}
                      </span>
                    )}
                    {streamingMeta?.fallbackUsed && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 text-[10px]">
                        Fallback from {streamingMeta.fallbackFrom}
                      </span>
                    )}
                  </div>

                  {streamingContent ? (
                    <div className="glass-card rounded-2xl px-4 py-3.5 text-sm leading-relaxed prose prose-slate dark:prose-invert prose-sm max-w-none prose-pre:bg-transparent prose-pre:p-0 prose-pre:border-0">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{ code: CodeBlock as never }}
                      >
                        {streamingContent}
                      </ReactMarkdown>
                      <span className="inline-block w-2 h-4 bg-sky-400 animate-pulse ml-0.5 align-middle" />
                    </div>
                  ) : (
                    <div className="glass-card rounded-2xl px-4 py-3 inline-flex items-center gap-2 text-xs text-slate-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                      <span>Thinking...</span>
                    </div>
                  )}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Composer Area */}
        <div className="px-4 pb-4 pt-2">
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Error / Voice / Vision Warnings */}
            {(errorBanner || voiceInput.voiceError || visionUnsupportedWarning) && (
              <div className="px-3.5 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                  <span>
                    {visionUnsupportedWarning ||
                      errorBanner ||
                      voiceInput.voiceError}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {errorBanner &&
                    messages.some((m) => m.role === "user") &&
                    !isLoading && (
                      <button
                        type="button"
                        onClick={() => {
                          const lastUser = [...messages]
                            .reverse()
                            .find((m) => m.role === "user");
                          if (lastUser) regenerateResponse(lastUser.id);
                        }}
                        className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-medium"
                      >
                        Retry
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorBanner(null);
                      voiceInput.clearVoiceError();
                    }}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Attached Documents & Images Preview */}
            {(pendingImages.length > 0 || sessionDocs.length > 0 || isUploadingDoc) && (
              <div className="flex flex-wrap gap-2">
                {pendingImages.map((img, i) => (
                  <div
                    key={i}
                    className="relative group rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-900"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="h-14 w-14 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPendingImages((prev) =>
                          prev.filter((_, idx) => idx !== i),
                        )
                      }
                      className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/70 text-white hover:bg-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                {sessionDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-xs"
                  >
                    <FileText className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    <span className="max-w-[140px] truncate font-medium">
                      {doc.fileName}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {doc.chunkCount} chunks
                    </span>
                    <button
                      type="button"
                      onClick={() => removeSessionDoc(doc.id)}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                {isUploadingDoc && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/60 text-xs text-slate-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                    Indexing document...
                  </div>
                )}
              </div>
            )}

            {/* Live Dictation Indicator */}
            {voiceInput.isRecording && !voiceModalOpen && (
              <div className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-500 flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                  Listening to microphone...
                  {voiceInput.interimText ? ` "${voiceInput.interimText}"` : ""}
                </span>
                <button
                  type="button"
                  onClick={voiceInput.stopRecording}
                  className="text-[11px] underline hover:no-underline"
                >
                  Stop
                </button>
              </div>
            )}

            {/* Main Composer Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="glass-card rounded-2xl p-2 flex items-end gap-2"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.txt,.md,.docx,.csv,.xlsx,.xls,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) processFiles(e.target.files);
                  e.target.value = "";
                }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading}
                className="p-2.5 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
                title="Attach documents or images"
              >
                <Paperclip className="h-4 w-4" />
              </button>

              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={
                  voiceInput.isRecording
                    ? "Listening... speak now"
                    : "Message AVEN AI..."
                }
                rows={1}
                disabled={isLoading || isImproving}
                className="flex-1 bg-transparent py-2.5 px-1 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-none max-h-40"
              />

              {/* Improve Prompt */}
              <button
                type="button"
                onClick={improvePrompt}
                disabled={!input.trim() || isLoading || isImproving}
                className="p-2.5 rounded-xl text-slate-400 hover:text-indigo-500 disabled:opacity-30 transition-colors shrink-0"
                title="Enhance prompt with AI"
              >
                {isImproving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
              </button>

              {/* Voice Input (dictation to composer) */}
              <button
                type="button"
                onClick={voiceInput.toggleRecording}
                disabled={isLoading}
                className={`p-2 sm:p-2.5 rounded-xl transition-colors shrink-0 ${
                  voiceInput.isRecording
                    ? "bg-rose-500/20 text-rose-500 animate-pulse"
                    : "text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
                }`}
                title={
                  voiceInput.isRecording
                    ? "Stop recording"
                    : "Voice input (speech-to-text)"
                }
              >
                {voiceInput.isRecording ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              {/* Voice-to-Voice Conversation Mode */}
              <button
                type="button"
                onClick={() => {
                  setVoiceModalOpen(true);
                  setVoiceMuted(false);
                  setVoiceLastUserText("");
                  setVoiceLastAiText("");
                  voiceInput.setKeepAlive(true);
                  if (voiceInput.supported && !voiceInput.isRecording) {
                    voiceInput.startRecording(false);
                  }
                }}
                className="p-2 sm:p-2.5 rounded-xl text-sky-500 hover:bg-sky-500/15 transition-colors shrink-0"
                title="Start voice-to-voice conversation"
              >
                <AudioLines className="h-4 w-4" />
              </button>

              {/* Send or Stop */}
              {isLoading ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  className="p-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition-colors shrink-0"
                  title="Stop generation"
                >
                  <Square className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() && pendingImages.length === 0}
                  className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-35 text-white transition-colors shrink-0"
                  title="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </form>

            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
              <p className="text-center flex-1">
                AVEN AI can make mistakes. Verify important information.{" "}
                <span className="hidden sm:inline">
                  • Enter to send • Shift + Enter for new line
                </span>
              </p>
              {input.length > 200 && (
                <span className="text-[10px] text-slate-500 tabular-nums shrink-0 ml-2">
                  {input.length} chars
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Voice-to-Voice Conversation Modal */}
      <VoiceModal
        open={voiceModalOpen}
        isListening={voiceInput.isRecording}
        isMuted={voiceMuted}
        isThinking={isLoading}
        isSpeaking={Boolean(voiceOutput.speakingMessageId)}
        isPaused={voiceOutput.isPaused}
        recognizedText={voiceInput.interimText || voiceLastUserText}
        aiResponseText={isLoading ? streamingContent : voiceLastAiText}
        voiceError={voiceInput.voiceError || errorBanner}
        onToggleMute={() => {
          const nextMuted = !voiceMuted;
          setVoiceMuted(nextMuted);
          if (nextMuted) voiceInput.abortRecording();
          else if (!isLoading && !voiceOutput.speakingMessageId) {
            setVoiceLastUserText("");
            voiceInput.startRecording(false);
          }
        }}
        onStopSpeaking={() => {
          voiceOutput.stop();
          if (!voiceMuted && !isLoading && voiceInput.supported) {
            setVoiceLastUserText("");
            voiceInput.startRecording(false);
          }
        }}
        onPauseResumeSpeaking={() => voiceOutput.pauseOrResume()}
        onStopGeneration={() => {
          stopGeneration();
          if (!voiceMuted && voiceInput.supported) {
            setVoiceLastUserText("");
            setTimeout(() => voiceInput.startRecording(false), 120);
          }
        }}
        onEndConversation={() => {
          voiceInput.setKeepAlive(false);
          voiceOutput.stop();
          voiceInput.abortRecording();
          stopGeneration();
          setVoiceModalOpen(false);
        }}
      />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        providers={providers}
        freeMode={freeMode}
        latencyStats={latencyStats}
        preferences={preferences}
        voices={voiceOutput.voices}
        onUpdatePreferences={updatePreferences}
        onRefreshRegistry={refreshRegistry}
        onClearAllChats={handleClearAllChats}
      />
    </div>
  );
}
