"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export function useVoiceInput(options: {
  onTranscript: (text: string) => void;
  onFinalUtterance?: (text: string) => void;
}) {
  const { onTranscript, onFinalUtterance } = options;
  const [supported, setSupported] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const sessionTokenRef = useRef(0);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestTranscriptRef = useRef("");
  const consumedUpToIndexRef = useRef(0);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const onFinalUtteranceRef = useRef(onFinalUtterance);
  onFinalUtteranceRef.current = onFinalUtterance;

  const clearSilenceTimer = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    setSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => clearSilenceTimer();
  }, []);

  const stopRecording = useCallback(() => {
    clearSilenceTimer();
    latestTranscriptRef.current = "";
    consumedUpToIndexRef.current = 0;
    sessionTokenRef.current += 1;
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    setInterimText("");
    setIsRecording(false);
  }, []);

  const abortRecording = useCallback(() => {
    clearSilenceTimer();
    latestTranscriptRef.current = "";
    consumedUpToIndexRef.current = 0;
    sessionTokenRef.current += 1;
    try {
      if (recognitionRef.current?.abort) {
        recognitionRef.current.abort();
      } else {
        recognitionRef.current?.stop();
      }
    } catch {
      // Ignore abort errors
    }
    setInterimText("");
    setIsRecording(false);
  }, []);

  const startRecording = useCallback((continuous = true) => {
    if (typeof window === "undefined") return;
    setVoiceError(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError(
        "Speech recognition is not supported in this browser. Try Chrome or Edge.",
      );
      return;
    }

    try {
      // Cleanly abort any prior instance before starting a fresh one
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // ignore
      }

      clearSilenceTimer();
      latestTranscriptRef.current = "";
      consumedUpToIndexRef.current = 0;
      const token = ++sessionTokenRef.current;
      const rec = new SpeechRec();
      rec.continuous = continuous;
      rec.interimResults = true;

      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      rec.lang =
        tz === "Asia/Kolkata" || tz === "Asia/Calcutta"
          ? "en-IN"
          : (typeof navigator !== "undefined" && navigator.language) || "en-US";

      const commitUtterance = (text: string, upToIndex: number) => {
        const cleaned = text.replace(/\s+/g, " ").trim();
        if (!cleaned) return;
        clearSilenceTimer();
        consumedUpToIndexRef.current = upToIndex;
        latestTranscriptRef.current = "";
        setInterimText("");
        onTranscriptRef.current(cleaned);
        onFinalUtteranceRef.current?.(cleaned);
      };

      rec.onresult = (event) => {
        if (sessionTokenRef.current !== token) return;

        const startIdx = Math.max(event.resultIndex, consumedUpToIndexRef.current);
        let finalChunk = "";
        let interimChunk = "";
        let highestFinalIdx = startIdx;

        for (let i = startIdx; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || "";
          if (res.isFinal) {
            finalChunk += text + " ";
            highestFinalIdx = i + 1;
          } else {
            interimChunk += text + " ";
          }
        }

        const combinedFinal = finalChunk.replace(/\s+/g, " ").trim();
        const combinedInterim = interimChunk.replace(/\s+/g, " ").trim();

        if (combinedFinal) {
          commitUtterance(
            combinedInterim ? `${combinedFinal} ${combinedInterim}` : combinedFinal,
            event.results.length,
          );
          return;
        }

        if (combinedInterim) {
          latestTranscriptRef.current = combinedInterim;
          setInterimText(combinedInterim);

          if (onFinalUtteranceRef.current) {
            clearSilenceTimer();
            const targetIdx = event.results.length;
            silenceTimerRef.current = setTimeout(() => {
              if (sessionTokenRef.current !== token) return;
              const spoken = latestTranscriptRef.current;
              if (spoken) {
                commitUtterance(spoken, targetIdx);
              }
            }, 900);
          }
        } else {
          consumedUpToIndexRef.current = Math.max(
            consumedUpToIndexRef.current,
            highestFinalIdx,
          );
        }
      };

      rec.onerror = (event) => {
        if (sessionTokenRef.current !== token) return;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceError(
            "Microphone permission denied. Please allow microphone access in your browser.",
          );
        } else if (event.error !== "aborted" && event.error !== "no-speech") {
          setVoiceError(`Voice input error: ${event.error}`);
        }
        setInterimText("");
        setIsRecording(false);
      };

      rec.onend = () => {
        if (sessionTokenRef.current !== token) return;
        setInterimText("");
        setIsRecording(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setVoiceError("Could not start microphone recording.");
      setIsRecording(false);
    }
  }, []);

  const toggleRecording = useCallback(() => {
    if (isRecording) stopRecording();
    else startRecording(true);
  }, [isRecording, startRecording, stopRecording]);

  return {
    supported,
    isRecording,
    interimText,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    startRecording,
    stopRecording,
    abortRecording,
    toggleRecording,
  };
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " Code block omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[.*?\]\(.*?\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_~|-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreVoiceNaturalness(voice: SpeechSynthesisVoice): number {
  const n = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  // Prefer natural/neural online voices (Edge / Chrome / macOS)
  if (n.includes("natural") || n.includes("neural") || n.includes("online")) {
    score += 120;
  }
  if (
    n.includes("aria") ||
    n.includes("jenny") ||
    n.includes("guy") ||
    n.includes("sonia") ||
    n.includes("ryan") ||
    n.includes("ava") ||
    n.includes("andrew") ||
    n.includes("emma")
  ) {
    score += 40;
  }
  if (n.includes("google us english") || n.includes("google uk english")) {
    score += 80;
  } else if (n.includes("google")) {
    score += 55;
  }
  if (n.includes("enhanced") || n.includes("premium") || n.includes("samantha")) {
    score += 50;
  }
  // Deprioritize legacy robotic desktop voices
  if (n.includes("david") || n.includes("zira") || n.includes("mark")) {
    score -= 20;
  }
  if (!voice.localService) {
    score += 15;
  }
  const navLang =
    typeof navigator !== "undefined"
      ? navigator.language.toLowerCase().slice(0, 2)
      : "en";
  if (lang.startsWith(navLang)) {
    score += 25;
  } else if (lang.startsWith("en")) {
    score += 15;
  }
  return score;
}

function splitIntoSpeechChunks(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
  const chunks: string[] = [];
  let current = "";
  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if ((current + " " + trimmed).length > 220 && current) {
      chunks.push(current.trim());
      current = trimmed;
    } else {
      current = current ? `${current} ${trimmed}` : trimmed;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export function useVoiceOutput(options: {
  voiceName: string;
  rate: number;
  onSpeechEnd?: () => void;
}) {
  const { voiceName, rate, onSpeechEnd } = options;
  const [supported, setSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const onEndRef = useRef(onSpeechEnd);
  onEndRef.current = onSpeechEnd;
  const cancelledRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    setSupported(true);

    const loadVoices = () => {
      const available = window.speechSynthesis.getVoices();
      if (available.length > 0) {
        const sorted = [...available].sort(
          (a, b) => scoreVoiceNaturalness(b) - scoreVoiceNaturalness(a),
        );
        setVoices(sorted);
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    };
  }, []);

  const stop = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    cancelledRef.current = true;
    window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
    setIsPaused(false);
  }, []);

  const pauseOrResume = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else if (window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  }, []);

  const speak = useCallback(
    (messageId: string, text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      cancelledRef.current = false;
      window.speechSynthesis.cancel();

      const clean = stripMarkdownForSpeech(text);
      if (!clean) return;

      const chosenVoice = voiceName
        ? voices.find((v) => v.name === voiceName) || voices[0]
        : voices[0];

      const chunks = splitIntoSpeechChunks(clean);
      setSpeakingMessageId(messageId);
      setIsPaused(false);

      const speakChunk = (idx: number) => {
        if (cancelledRef.current || idx >= chunks.length) {
          if (!cancelledRef.current) {
            setSpeakingMessageId(null);
            setIsPaused(false);
            onEndRef.current?.();
          }
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[idx]);
        utterance.rate = Math.min(2, Math.max(0.5, rate || 1.02));
        utterance.pitch = 1.02;
        utterance.lang = "en-US";
        if (chosenVoice) utterance.voice = chosenVoice;

        utterance.onend = () => speakChunk(idx + 1);
        utterance.onerror = () => {
          setSpeakingMessageId(null);
          setIsPaused(false);
        };

        window.speechSynthesis.speak(utterance);
      };

      speakChunk(0);
    },
    [rate, voiceName, voices],
  );

  return {
    supported,
    voices,
    speakingMessageId,
    isPaused,
    speak,
    pauseOrResume,
    stop,
  };
}
