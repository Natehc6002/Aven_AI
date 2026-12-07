"use client";

import React from "react";
import {
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  VolumeX,
  PhoneOff,
  X,
} from "lucide-react";
import { AvenLogo } from "@/components/aven-logo";
import { VOICE_LANGUAGES } from "@/lib/chat-storage";

interface VoiceModalProps {
  open: boolean;
  isListening: boolean;
  isMuted: boolean;
  isThinking: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  voiceLanguage: string;
  recognizedText: string;
  aiResponseText: string;
  voiceError: string | null;
  onChangeVoiceLanguage: (lang: string) => void;
  onToggleMute: () => void;
  onStartListening: () => void;
  onStopSpeaking: () => void;
  onPauseResumeSpeaking: () => void;
  onStopGeneration: () => void;
  onEndConversation: () => void;
}

export function VoiceModal({
  open,
  isListening,
  isMuted,
  isThinking,
  isSpeaking,
  isPaused,
  voiceLanguage,
  recognizedText,
  aiResponseText,
  voiceError,
  onChangeVoiceLanguage,
  onToggleMute,
  onStartListening,
  onStopSpeaking,
  onPauseResumeSpeaking,
  onStopGeneration,
  onEndConversation,
}: VoiceModalProps) {
  if (!open) return null;

  let statusLabel = "Tap to Speak";
  let orbStyle = "from-slate-500/30 to-indigo-500/30";
  const isIdle = !isMuted && !isThinking && !isSpeaking && !isListening;

  if (isMuted) {
    statusLabel = "Microphone Muted";
    orbStyle = "from-slate-500/20 to-slate-600/20";
  } else if (isThinking) {
    statusLabel = "Thinking...";
    orbStyle = "from-indigo-500/50 to-purple-500/50 animate-pulse";
  } else if (isSpeaking) {
    statusLabel = isPaused ? "Speech Paused" : "AVEN AI Speaking";
    orbStyle = isPaused
      ? "from-sky-500/30 to-indigo-500/30"
      : "from-sky-400/60 via-indigo-500/60 to-purple-500/60 animate-pulse";
  } else if (isListening) {
    statusLabel = "Listening...";
    orbStyle = "from-emerald-400/50 via-sky-500/50 to-indigo-500/50 animate-pulse";
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Top bar */}
        <div className="px-5 py-4 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800/80">
          <AvenLogo size={24} subtitle="Voice Conversation" />
          <div className="flex items-center gap-2">
            <select
              value={voiceLanguage}
              onChange={(e) => onChangeVoiceLanguage(e.target.value)}
              className="px-2 py-1 text-[11px] rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              title="Voice language"
            >
              {VOICE_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onEndConversation}
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Cancel & close voice mode"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Animated Audio Orb */}
        <div className="px-6 py-8 flex flex-col items-center text-center space-y-5">
          <button
            type="button"
            onClick={() => {
              if (isIdle) onStartListening();
            }}
            disabled={!isIdle}
            className={`relative flex items-center justify-center focus:outline-none ${
              isIdle ? "cursor-pointer hover:scale-105 transition-transform" : "cursor-default"
            }`}
            title={isIdle ? "Tap to speak" : statusLabel}
          >
            <div
              className={`w-32 h-32 rounded-full bg-gradient-to-tr ${orbStyle} blur-xl absolute`}
            />
            <div
              className={`relative w-24 h-24 rounded-full bg-gradient-to-tr ${orbStyle} border border-white/20 flex items-center justify-center shadow-lg`}
            >
              <div className="flex items-center gap-1 h-8">
                {[0.4, 0.8, 1, 0.7, 0.5].map((scale, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 rounded-full bg-white/90 transition-all duration-300 ${
                      (isListening && !isMuted) || (isSpeaking && !isPaused)
                        ? "animate-bounce"
                        : ""
                    }`}
                    style={{
                      height: `${Math.round(scale * 28)}px`,
                      animationDelay: `${idx * 90}ms`,
                    }}
                  />
                ))}
              </div>
            </div>
          </button>

          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {statusLabel}
            </p>
            {voiceError && (
              <p className="text-xs text-rose-500 mt-1">{voiceError}</p>
            )}
          </div>

          {/* Live Transcript & Response */}
          <div className="w-full space-y-2.5 text-left max-h-48 overflow-y-auto">
            {recognizedText && (
              <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">
                  You
                </p>
                <p className="text-xs text-slate-800 dark:text-slate-200">
                  {recognizedText}
                </p>
              </div>
            )}

            {aiResponseText && (
              <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/20">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-500 dark:text-sky-400 mb-0.5">
                  AVEN AI
                </p>
                <p className="text-xs text-slate-800 dark:text-slate-200 line-clamp-5 whitespace-pre-wrap">
                  {aiResponseText}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="px-5 py-4 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-center gap-2.5">
          {/* Tap to Speak when idle */}
          {isIdle && (
            <button
              type="button"
              onClick={onStartListening}
              className="px-4 py-2.5 rounded-full text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition-colors shadow-sm"
              title="Tap to speak"
            >
              <Mic className="h-4 w-4" />
              <span>Tap to Speak</span>
            </button>
          )}

          {/* Mute / Unmute */}
          <button
            type="button"
            onClick={onToggleMute}
            className={`px-3.5 py-2.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors ${
              isMuted
                ? "bg-amber-500/20 text-amber-500 border border-amber-500/40"
                : "bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700"
            }`}
            title={isMuted ? "Unmute microphone" : "Mute microphone"}
          >
            {isMuted ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
            <span>{isMuted ? "Unmute" : "Mute"}</span>
          </button>

          {/* Pause / Resume & Stop Speaking */}
          {isSpeaking && (
            <>
              <button
                type="button"
                onClick={onPauseResumeSpeaking}
                className="px-3.5 py-2.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-500 border border-sky-500/30 flex items-center gap-1.5"
                title={isPaused ? "Resume speech" : "Pause speech"}
              >
                {isPaused ? (
                  <Play className="h-4 w-4" />
                ) : (
                  <Pause className="h-4 w-4" />
                )}
                <span>{isPaused ? "Resume" : "Pause"}</span>
              </button>
              <button
                type="button"
                onClick={onStopSpeaking}
                className="px-3.5 py-2.5 rounded-full text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1.5"
                title="Stop speaking immediately"
              >
                <VolumeX className="h-4 w-4" />
                <span>Stop Speaking</span>
              </button>
            </>
          )}

          {/* Stop Generation */}
          {isThinking && (
            <button
              type="button"
              onClick={onStopGeneration}
              className="px-3.5 py-2.5 rounded-full text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5"
              title="Stop generating response"
            >
              <Square className="h-4 w-4" />
              <span>Stop Generating</span>
            </button>
          )}

          {/* End / Cancel Conversation */}
          <button
            type="button"
            onClick={onEndConversation}
            className="px-4 py-2.5 rounded-full text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5"
            title="End voice conversation (keeps chat history)"
          >
            <PhoneOff className="h-4 w-4" />
            <span>End</span>
          </button>
        </div>
      </div>
    </div>
  );
}
