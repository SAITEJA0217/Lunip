import React, { useState } from 'react';
import {
  Cpu,
  HardDrive,
  Battery,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Mic,
  MicOff,
  Send,
  Loader2,
  AlertTriangle,
  Radio,
  ChevronDown,
  ChevronUp,
  Square,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { type AgentOrbState } from '@/components/agent/AgentOrb';
import { LunipRobot } from '@/components/LunipRobot';
import type {
  CommandExecutionResult,
  ConversationTurn,
  SystemMetrics,
} from '@avesya/shared';

export type ContinuousVoiceUiState =
  | 'off'
  | 'listening'
  | 'processing'
  | 'executing'
  | 'error';

export interface ExecutionStepProgress {
  label: string;
  status: 'pending' | 'running' | 'done' | 'failed';
  detail?: string;
}

export interface CompoundExecutionProgress {
  understood: string;
  steps: ExecutionStepProgress[];
  summary?: string;
  failed?: boolean;
}

interface HomeProps {
  commandInput: string;
  onCommandInputChange: (val: string) => void;
  onExecuteCommand: (text: string) => void;
  isListening: boolean;
  isProcessing: boolean;
  onToggleVoice: () => void;
  voiceStatusText: string;
  continuousEnabled: boolean;
  continuousState: ContinuousVoiceUiState;
  continuousStatusMessage: string;
  onToggleContinuous: () => void;
  orbState: AgentOrbState;
  lastResult: CommandExecutionResult | null;
  compoundProgress: CompoundExecutionProgress | null;
  pendingConfirmToken: string | null;
  onConfirmAction: (approved: boolean) => void;
  metrics: SystemMetrics | null;
  conversationTurns: ConversationTurn[];
  onClearConversation: () => void;
  isSpeaking: boolean;
  onStopSpeaking: () => void;
  agentStatusText?: string;
}

const CONTEXTUAL_SUGGESTIONS = [
  'What time is it?',
  'Explain artificial intelligence',
  'Open Chrome and search for AI news',
  'What is my battery status?',
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning.';
  if (hour < 17) return 'Good afternoon.';
  return 'Good evening.';
}

export const Home: React.FC<HomeProps> = ({
  commandInput,
  onCommandInputChange,
  onExecuteCommand,
  isListening,
  isProcessing,
  onToggleVoice,
  voiceStatusText,
  continuousEnabled,
  continuousState,
  continuousStatusMessage,
  onToggleContinuous,
  orbState,
  lastResult,
  compoundProgress,
  pendingConfirmToken,
  onConfirmAction,
  metrics,
  conversationTurns,
  onClearConversation,
  isSpeaking,
  onStopSpeaking,
  agentStatusText,
}) => {
  const [showSystemDetails, setShowSystemDetails] = useState(false);

  const micActive = isListening || continuousState === 'listening';

  return (
    <div className="flex min-h-[calc(100vh-5.5rem)] flex-col justify-between">
      {/* Central Agent Core */}
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center py-4 text-center">
        <LunipRobot
          state={orbState}
          size={172}
          isSpeaking={isSpeaking}
          showMicrocopy
        />

        <div className="mt-5">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F8FAFC]">
            {getGreeting()}
          </h1>
          <p className="mt-1.5 text-sm text-[#8A96A8]">
            What would you like me to do?
          </p>
        </div>

        {/* Voice Interaction Controls */}
        <div className="mt-6 flex flex-col items-center gap-3">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onToggleVoice}
              title={isListening ? 'Stop listening and transcribe' : 'Push to talk'}
              className={`flex h-14 w-14 items-center justify-center rounded-full border transition-all ${
                micActive
                  ? 'border-[#3B82F6] bg-[#2563EB] text-[#F8FAFC] shadow-[0_0_28px_rgba(37,99,235,0.65)]'
                  : 'border-[#1E293B] bg-[#0E1422] text-[#F8FAFC] hover:border-[#2563EB]'
              }`}
            >
              {micActive ? (
                <Mic className="h-6 w-6 animate-pulse" />
              ) : (
                <MicOff className="h-6 w-6 text-[#8A96A8]" />
              )}
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={continuousEnabled}
              aria-label="Continuous Voice Mode"
              onClick={onToggleContinuous}
              className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                continuousEnabled
                  ? 'border-[#2563EB] bg-[#2563EB]/20 text-[#F8FAFC]'
                  : 'border-[#1E293B] bg-[#0E1422] text-[#8A96A8] hover:text-[#F8FAFC]'
              }`}
            >
              <Radio
                className={`h-3.5 w-3.5 ${
                  continuousState === 'listening'
                    ? 'text-[#3B82F6] animate-pulse'
                    : 'text-[#D4AF37]'
                }`}
              />
              <span>Continuous Voice Mode: {continuousEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <p className="text-xs text-[#8A96A8]">
              {agentStatusText ||
                (continuousEnabled ? continuousStatusMessage : voiceStatusText)}
            </p>
            {isSpeaking && (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="flex items-center gap-1 rounded-full border border-[#D4AF37]/50 bg-[#0E1422] px-2.5 py-0.5 text-[11px] font-medium text-[#D4AF37] transition-colors hover:bg-[#D4AF37]/10"
              >
                <Square className="h-2.5 w-2.5 fill-current" />
                <span>Stop Speaking</span>
              </button>
            )}
          </div>
        </div>

        {/* Minimal Command Input */}
        <div className="mt-5 w-full">
          <div className="flex items-center gap-2 rounded-xl border border-[#1E293B] bg-[#0E1422] px-3 py-1.5 transition-colors focus-within:border-[#2563EB]">
            <input
              type="text"
              value={commandInput}
              onChange={(e) => onCommandInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && commandInput.trim() && !isProcessing) {
                  onExecuteCommand(commandInput.trim());
                }
              }}
              placeholder='Ask a question or command LUNIP in English or Tenglish...'
              className="h-10 flex-1 bg-transparent px-1 text-sm text-[#F8FAFC] placeholder-[#8A96A8] focus:outline-none"
            />
            <button
              type="button"
              disabled={!commandInput.trim() || isProcessing}
              onClick={() => commandInput.trim() && onExecuteCommand(commandInput.trim())}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-semibold text-[#F8FAFC] transition-opacity hover:opacity-90 disabled:opacity-35"
            >
              {isProcessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>Execute</span>
            </button>
          </div>

          {/* 4 Small Contextual Suggestions */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {CONTEXTUAL_SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onExecuteCommand(s)}
                className="rounded-full border border-[#1E293B] bg-[#0E1422]/70 px-3 py-1 text-[11px] text-[#8A96A8] transition-colors hover:border-[#2563EB]/60 hover:text-[#F8FAFC]"
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Active Agent Task / Confirmation (No Recent Commands) */}
        <div className="mt-5 w-full space-y-3 text-left">
          {pendingConfirmToken && lastResult && (
            <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/50 bg-[#0E1422] p-3.5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                <div>
                  <div className="text-xs font-semibold text-[#F8FAFC]">
                    Confirmation Required
                  </div>
                  <p className="mt-0.5 text-xs text-[#8A96A8]">{lastResult.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onConfirmAction(false)}
                  className="rounded-lg border border-[#1E293B] px-3 py-1 text-xs text-[#8A96A8] hover:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  onClick={() => onConfirmAction(true)}
                  className="rounded-lg bg-[#2563EB] px-3 py-1 text-xs font-semibold text-[#F8FAFC]"
                >
                  Confirm &amp; Execute
                </button>
              </div>
            </div>
          )}

          {compoundProgress && (
            <div
              className={`rounded-xl border p-3.5 ${
                compoundProgress.failed
                  ? 'border-rose-500/40 bg-rose-500/10'
                  : 'border-[#2563EB]/40 bg-[#0E1422]'
              }`}
            >
              <div className="text-xs font-semibold text-[#F8FAFC]">
                Understood: {compoundProgress.understood}
              </div>
              <div className="mt-2 space-y-1">
                {compoundProgress.steps.map((s, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-xs">
                    <span
                      className={`inline-block h-1.5 w-1.5 rounded-full ${
                        s.status === 'done'
                          ? 'bg-[#D4AF37]'
                          : s.status === 'running'
                          ? 'bg-[#3B82F6] animate-pulse'
                          : s.status === 'failed'
                          ? 'bg-rose-400'
                          : 'bg-[#1E293B]'
                      }`}
                    />
                    <span
                      className={
                        s.status === 'failed'
                          ? 'text-rose-400'
                          : s.status === 'done'
                          ? 'text-[#F8FAFC]'
                          : 'text-[#8A96A8]'
                      }
                    >
                      {s.label}
                    </span>
                  </div>
                ))}
              </div>
              {compoundProgress.summary && (
                <p className="mt-2 text-xs font-medium text-[#D4AF37]">
                  {compoundProgress.summary}
                </p>
              )}
            </div>
          )}

          {!pendingConfirmToken && !compoundProgress && lastResult && (
            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
                lastResult.success
                  ? 'border-[#2563EB]/40 bg-[#0E1422] text-[#F8FAFC]'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span>{lastResult.message}</span>
              <span className="ml-3 shrink-0 text-[10px] text-[#8A96A8]">
                {lastResult.intent}
              </span>
            </div>
          )}

          {conversationTurns.length > 0 && (
            <div className="mt-3 rounded-xl border border-[#1E293B]/80 bg-[#0E1422]/80 p-3.5">
              <div className="mb-2 flex items-center justify-between border-b border-[#1E293B]/60 pb-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#8A96A8]">
                  Conversation
                </span>
                <button
                  type="button"
                  onClick={onClearConversation}
                  className="flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[#8A96A8] transition-colors hover:bg-[#1E293B]/60 hover:text-[#F8FAFC]"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              </div>
              <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
                {conversationTurns.map((turn, idx) => (
                  <div
                    key={`${turn.timestamp}-${idx}`}
                    className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                      turn.role === 'user'
                        ? 'ml-8 border border-[#1E293B] bg-[#07090F]/70 text-[#8A96A8]'
                        : 'mr-4 border border-[#2563EB]/30 bg-[#07090F]/90 text-[#F8FAFC]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[10px] text-[#8A96A8]">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold uppercase tracking-wide text-[#3B82F6]">
                          {turn.role === 'user' ? 'You' : 'LUNIP'}
                        </span>
                        {turn.role === 'assistant' && turn.answerStatus && (
                          <span className="text-[9px] text-[#8A96A8]">
                            {turn.answerStatus === 'local'
                              ? 'Answered locally'
                              : turn.answerStatus === 'cached'
                              ? 'Using cached information'
                              : turn.answerStatus === 'offline'
                              ? 'Offline response'
                              : 'Researched online'}
                          </span>
                        )}
                      </div>
                      {turn.category && (
                        <span className="rounded bg-[#1E293B]/70 px-1.5 py-0.5 text-[9px] text-[#D4AF37]">
                          {turn.category}
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-line">{turn.text}</p>
                    {turn.sources && turn.sources.length > 0 && (
                      <div className="mt-2 border-t border-[#1E293B]/60 pt-1.5">
                        <div className="mb-1 text-[9px] font-semibold uppercase tracking-wider text-[#8A96A8]">
                          Sources
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {turn.sources.map((src, sIdx) => (
                            <a
                              key={sIdx}
                              href={src.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[#1E293B] bg-[#0E1422] px-2 py-0.5 text-[10px] text-[#3B82F6] transition-colors hover:border-[#3B82F6]"
                            >
                              <span>{src.title}</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact System Status Strip */}
      <footer className="mx-auto w-full max-w-3xl border-t border-[#1E293B]/60 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#8A96A8]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-[#3B82F6]" />
              CPU {metrics ? `${metrics.cpuUsagePercent}%` : '—'}
            </span>
            <span className="flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-[#3B82F6]" />
              RAM {metrics ? `${metrics.memoryUsagePercent}%` : '—'}
            </span>
            <span className="flex items-center gap-1.5">
              <Battery className="h-3.5 w-3.5 text-[#D4AF37]" />
              {metrics?.batteryPercent != null ? `${metrics.batteryPercent}%` : 'AC'}
            </span>
            <span className="flex items-center gap-1.5">
              {metrics?.isMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#3B82F6]" />
              )}
              {metrics ? (metrics.isMuted ? 'Muted' : `${metrics.volumePercent}%`) : '—'}
            </span>
            <span className="flex items-center gap-1.5">
              {metrics?.wifiConnected ? (
                <Wifi className="h-3.5 w-3.5 text-[#3B82F6]" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-[#8A96A8]" />
              )}
              {metrics?.wifiConnected ? metrics.wifiSsid || 'Wi-Fi' : 'Offline'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowSystemDetails((v) => !v)}
            className="flex items-center gap-1 text-[11px] text-[#8A96A8] hover:text-[#F8FAFC]"
          >
            <span>System</span>
            {showSystemDetails ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronUp className="h-3 w-3" />
            )}
          </button>
        </div>

        {showSystemDetails && metrics && (
          <div className="mt-2 flex flex-wrap gap-4 rounded-lg border border-[#1E293B] bg-[#0E1422] px-3 py-2 text-[11px] text-[#8A96A8]">
            <span>Host: {metrics.hostname}</span>
            <span>OS: {metrics.osVersion}</span>
            <span>
              Memory: {Math.round(metrics.memoryUsedMb / 1024)} /{' '}
              {Math.round(metrics.memoryTotalMb / 1024)} GB
            </span>
          </div>
        )}
      </footer>
    </div>
  );
};
