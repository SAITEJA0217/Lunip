import React from 'react';
import {
  Mic,
  MicOff,
  Pin,
  PinOff,
  Maximize2,
  Minus,
  X,
  Send,
  Radio,
} from 'lucide-react';
import { type AgentOrbState } from './AgentOrb';
import { LunipRobot } from '../LunipRobot';
import { LunipLogo } from '../shared/LunipLogo';
import type { CompoundExecutionProgress } from '@/pages/Home';
import type { CommandExecutionResult } from '@avesya/shared';

interface FloatingAgentProps {
  orbState: AgentOrbState;
  isSpeaking?: boolean;
  statusLabel: string;
  commandInput: string;
  onCommandInputChange: (val: string) => void;
  onExecuteCommand: (text: string) => void;
  isListening: boolean;
  isProcessing: boolean;
  onToggleVoice: () => void;
  continuousEnabled: boolean;
  onToggleContinuous: () => void;
  alwaysOnTop: boolean;
  onToggleAlwaysOnTop: () => void;
  onExpand: () => void;
  onMinimize: () => void;
  onClose: () => void;
  compoundProgress: CompoundExecutionProgress | null;
  lastResult: CommandExecutionResult | null;
}

export const FloatingAgent: React.FC<FloatingAgentProps> = ({
  orbState,
  isSpeaking = false,
  statusLabel,
  commandInput,
  onCommandInputChange,
  onExecuteCommand,
  isListening,
  isProcessing,
  onToggleVoice,
  continuousEnabled,
  onToggleContinuous,
  alwaysOnTop,
  onToggleAlwaysOnTop,
  onExpand,
  onMinimize,
  onClose,
  compoundProgress,
  lastResult,
}) => {
  return (
    <div className="flex h-screen w-screen flex-col justify-between bg-[#07090F] p-4 text-[#F8FAFC]">
      {/* Draggable HUD Header */}
      <div
        data-tauri-drag-region
        className="flex items-center justify-between border-b border-[#1E293B]/80 pb-2.5"
      >
        <div className="flex items-center gap-2">
          <LunipLogo size={24} />
          <span className="font-display text-xs font-bold tracking-[0.18em] text-[#F8FAFC]">
            LUNIP
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleAlwaysOnTop}
            title={alwaysOnTop ? 'Disable Always on Top' : 'Enable Always on Top'}
            className={`rounded p-1.5 transition-colors ${
              alwaysOnTop
                ? 'bg-[#2563EB]/20 text-[#D4AF37]'
                : 'text-[#8A96A8] hover:text-[#F8FAFC]'
            }`}
          >
            {alwaysOnTop ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onExpand}
            title="Expand to full window"
            className="rounded p-1.5 text-[#8A96A8] hover:text-[#F8FAFC]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onMinimize}
            title="Minimize"
            className="rounded p-1.5 text-[#8A96A8] hover:text-[#F8FAFC]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="rounded p-1.5 text-[#8A96A8] hover:text-rose-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Central Compact LUNI Mascot & Status */}
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-3">
        <LunipRobot state={orbState} size={108} compact isSpeaking={isSpeaking} />
        <div className="text-center">
          <p className="text-xs font-medium text-[#F8FAFC]">{statusLabel}</p>
          {compoundProgress && (
            <p className="mt-1 max-w-[360px] truncate text-[11px] text-[#3B82F6]">
              {compoundProgress.summary ||
                compoundProgress.steps.find((s) => s.status === 'running')?.label ||
                compoundProgress.understood}
            </p>
          )}
          {!compoundProgress && lastResult && (
            <p
              className={`mt-1 max-w-[360px] truncate text-[11px] ${
                lastResult.success ? 'text-[#D4AF37]' : 'text-rose-400'
              }`}
            >
              {lastResult.message}
            </p>
          )}
        </div>

        {/* Mic + Continuous Controls */}
        <div className="mt-1 flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleVoice}
            title={isListening ? 'Stop listening' : 'Push to talk'}
            className={`flex h-11 w-11 items-center justify-center rounded-full border transition-all ${
              isListening
                ? 'border-[#3B82F6] bg-[#2563EB] text-[#F8FAFC] shadow-[0_0_20px_rgba(37,99,235,0.6)]'
                : 'border-[#1E293B] bg-[#0E1422] text-[#F8FAFC] hover:border-[#3B82F6]'
            }`}
          >
            {isListening ? <Mic className="h-5 w-5 animate-pulse" /> : <MicOff className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={onToggleContinuous}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${
              continuousEnabled
                ? 'border-[#2563EB] bg-[#2563EB]/20 text-[#F8FAFC]'
                : 'border-[#1E293B] bg-[#0E1422] text-[#8A96A8] hover:text-[#F8FAFC]'
            }`}
          >
            <Radio className="h-3 w-3 text-[#D4AF37]" />
            <span>Continuous: {continuousEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {/* Compact Command Input */}
      <div className="flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#0E1422] px-3 py-1.5 focus-within:border-[#2563EB]">
        <input
          type="text"
          value={commandInput}
          onChange={(e) => onCommandInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && commandInput.trim() && !isProcessing) {
              onExecuteCommand(commandInput.trim());
            }
          }}
          placeholder="Tell LUNIP what to do..."
          className="h-8 flex-1 bg-transparent text-xs text-[#F8FAFC] placeholder-[#8A96A8] focus:outline-none"
        />
        <button
          type="button"
          disabled={!commandInput.trim() || isProcessing}
          onClick={() => commandInput.trim() && onExecuteCommand(commandInput.trim())}
          className="rounded-md bg-[#2563EB] p-1.5 text-[#F8FAFC] disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
