import type { ImageAttachmentInput } from "./providers/types";
import type { RoutingMode, TaskType } from "./router/agent-router";
import type { SearchResult } from "./search";

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface MessageMetrics {
  firstTokenMs?: number;
  totalMs?: number;
  tokensPerSecond?: number;
  selectionTimeMs?: number;
  verificationTimeMs?: number;
}

export interface MessageAttachmentSummary {
  name: string;
  type: "image" | "document";
  sizeBytes?: number;
  chunkCount?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  modelId?: string;
  modelName?: string;
  providerName?: string;
  routingMode?: RoutingMode;
  taskType?: TaskType;
  routingReason?: string;
  fallbackUsed?: boolean;
  fallbackFrom?: string;
  fallbackReason?: string;
  verification?: {
    passed: boolean;
    confidence: "high" | "medium" | "low";
    issues: string[];
  };
  sources?: SearchResult[];
  metrics?: MessageMetrics;
  feedback?: "up" | "down";
  images?: ImageAttachmentInput[];
  attachments?: MessageAttachmentSummary[];
}

export interface AvenPreferences {
  routingMode: RoutingMode;
  selectedModel: string;
  temperature: number;
  systemPrompt: string;
  autoFallback: boolean;
  contextWindow: number;
  theme: "dark" | "light";
  voiceName: string;
  voiceLanguage: string;
  voiceRate: number;
  autoReadResponses: boolean;
  continuousVoice: boolean;
}

export const VOICE_LANGUAGES = [
  { code: "en-IN", label: "English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "hi-IN", label: "Hindi (हिन्दी)" },
  { code: "kn-IN", label: "Kannada (ಕನ್ನಡ)" },
  { code: "ta-IN", label: "Tamil (தமிழ்)" },
  { code: "te-IN", label: "Telugu (తెలుగు)" },
  { code: "ml-IN", label: "Malayalam (മലയാളം)" },
  { code: "mr-IN", label: "Marathi (मराठी)" },
  { code: "bn-IN", label: "Bengali (বাংলা)" },
  { code: "gu-IN", label: "Gujarati (ગુજરાતી)" },
  { code: "pa-IN", label: "Punjabi (ਪੰਜਾਬੀ)" },
] as const;

export const DEFAULT_PREFERENCES: AvenPreferences = {
  routingMode: "auto",
  selectedModel: "gemini:gemini-3.5-flash",
  temperature: 0.7,
  systemPrompt: "",
  autoFallback: true,
  contextWindow: 20,
  theme: "dark",
  voiceName: "",
  voiceLanguage: "en-IN",
  voiceRate: 1.0,
  autoReadResponses: false,
  continuousVoice: false,
};

const SESSIONS_KEY = "aven-ai-sessions";
const LEGACY_SESSIONS_KEY = "knowledge-ai-sessions";
const MESSAGES_PREFIX = "aven-ai-messages-";
const LEGACY_MESSAGES_PREFIX = "knowledge-ai-messages-";
const ACTIVE_SESSION_KEY = "aven-ai-active-session";
const LEGACY_ACTIVE_SESSION_KEY = "knowledge-ai-active-session";
const PREFS_KEY = "aven-ai-preferences";

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadSessions(): ChatSession[] {
  if (typeof window === "undefined") return [];
  try {
    let raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_SESSIONS_KEY);
      if (raw) {
        localStorage.setItem(SESSIONS_KEY, raw);
      }
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((s) => ({
      id: s.id || generateId(),
      title: s.title && String(s.title).trim() ? String(s.title) : "New Chat",
      createdAt: s.createdAt || new Date().toISOString(),
      updatedAt: s.updatedAt || new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

export function saveSessions(sessions: ChatSession[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  } catch (err) {
    console.error("Failed to save sessions:", err);
  }
}

export function loadMessages(sessionId: string): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    let raw = localStorage.getItem(MESSAGES_PREFIX + sessionId);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_MESSAGES_PREFIX + sessionId);
      if (raw) {
        localStorage.setItem(MESSAGES_PREFIX + sessionId, raw);
      }
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMessages(sessionId: string, messages: ChatMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MESSAGES_PREFIX + sessionId, JSON.stringify(messages));
  } catch (err) {
    console.error("Failed to save messages:", err);
  }
}

export function deleteSessionMessages(sessionId: string): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(MESSAGES_PREFIX + sessionId);
  localStorage.removeItem(LEGACY_MESSAGES_PREFIX + sessionId);
}

export function clearAllChatData(): void {
  if (typeof window === "undefined") return;
  const sessions = loadSessions();
  for (const s of sessions) {
    deleteSessionMessages(s.id);
  }
  localStorage.removeItem(SESSIONS_KEY);
  localStorage.removeItem(LEGACY_SESSIONS_KEY);
  localStorage.removeItem(ACTIVE_SESSION_KEY);
  localStorage.removeItem(LEGACY_ACTIVE_SESSION_KEY);
}

export function getActiveSessionId(): string | null {
  if (typeof window === "undefined") return null;
  return (
    localStorage.getItem(ACTIVE_SESSION_KEY) ||
    localStorage.getItem(LEGACY_ACTIVE_SESSION_KEY)
  );
}

export function setActiveSessionId(id: string | null): void {
  if (typeof window === "undefined") return;
  if (id) localStorage.setItem(ACTIVE_SESSION_KEY, id);
  else localStorage.removeItem(ACTIVE_SESSION_KEY);
}

export function loadPreferences(): AvenPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: AvenPreferences): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch (err) {
    console.error("Failed to save preferences:", err);
  }
}

export function extractTitleFromMessages(messages: ChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === "user");
  if (!firstUser) return "New Chat";
  const text = firstUser.content.trim().replace(/\s+/g, " ");
  if (!text) return "Attachment Chat";
  return text.length > 42 ? `${text.slice(0, 42)}...` : text;
}
