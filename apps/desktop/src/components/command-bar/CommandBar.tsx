import React from 'react';
import { Mic, MicOff, Send, Loader2 } from 'lucide-react';

interface CommandBarProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: (text: string) => void;
  isListening: boolean;
  isProcessing: boolean;
  onToggleVoice: () => void;
  voiceStatusText: string;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  value,
  onChange,
  onSubmit,
  isListening,
  isProcessing,
  onToggleVoice,
  voiceStatusText,
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && value.trim() && !isProcessing) {
      onSubmit(value.trim());
    }
  };

  return (
    <div className="w-full">
      <div className="flex items-center gap-2 rounded-xl border border-[#253045] bg-[#161D2B] p-2 transition-colors focus-within:border-[#35C8BE]">
        <button
          type="button"
          onClick={onToggleVoice}
          title={isListening ? 'Stop listening and transcribe' : 'Push to talk (Voice)'}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-all ${
            isListening
              ? 'bg-[#35C8BE] text-[#10151F] shadow-[0_0_16px_rgba(53,200,190,0.45)]'
              : 'bg-[#1D2638] text-[#8491A5] hover:text-[#35C8BE]'
          }`}
        >
          {isListening ? <Mic className="h-5 w-5 animate-pulse" /> : <MicOff className="h-5 w-5" />}
        </button>

        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder='Type a command in English or Tenglish (e.g. "Open Chrome" or "Screenshot teeyi")...'
          className="h-11 flex-1 bg-transparent px-2 text-sm text-[#F5F7FA] placeholder-[#8491A5] focus:outline-none"
        />

        <button
          type="button"
          disabled={!value.trim() || isProcessing}
          onClick={() => value.trim() && onSubmit(value.trim())}
          className="flex h-11 items-center gap-2 rounded-lg bg-[#35C8BE] px-4 text-sm font-semibold text-[#10151F] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isProcessing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          <span>Execute</span>
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between px-1 text-xs text-[#8491A5]">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              isListening ? 'bg-[#35C8BE] animate-ping' : 'bg-[#253045]'
            }`}
          />
          <span>{voiceStatusText}</span>
        </div>
        <span>Supports English • తెలుగు • Tenglish</span>
      </div>
    </div>
  );
};
