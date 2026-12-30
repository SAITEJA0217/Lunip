import React, { useState } from 'react';
import {
  Download,
  CheckCircle2,
  Volume2,
  RefreshCw,
  Mic,
  MicOff,
  Shield,
  Activity,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import type {
  AppSettings,
  DiscoverySummary,
  MicrophoneDeviceInfo,
  VoiceDiagnosticsReport,
  WakeWordStatus,
} from '@avesya/shared';
import type { AudioDeviceInfo, VoiceStatus } from '@/services/tauri';

interface SettingsProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  voiceStatus: VoiceStatus | null;
  wakeWordStatus: WakeWordStatus | null;
  onToggleMicMute: (muted: boolean) => Promise<void>;
  onTestWakeWord: () => Promise<string>;
  onRunDiagnostics: () => Promise<VoiceDiagnosticsReport>;
  onTestMicrophone: () => Promise<string>;
  detailedMicDevices: MicrophoneDeviceInfo[];
  onRefreshMicDevices: () => Promise<void>;
  audioDevices: AudioDeviceInfo[];
  onDownloadModel: (modelId: string) => Promise<string>;
  onTestTts: (text: string, rate: number) => Promise<void>;
  discoverySummary: DiscoverySummary | null;
  onRefreshApps: () => Promise<void>;
}

export const Settings: React.FC<SettingsProps> = ({
  settings,
  onSaveSettings,
  voiceStatus,
  wakeWordStatus,
  onToggleMicMute,
  onTestWakeWord,
  onRunDiagnostics,
  onTestMicrophone,
  detailedMicDevices,
  onRefreshMicDevices,
  audioDevices,
  onDownloadModel,
  onTestTts,
  discoverySummary,
  onRefreshApps,
}) => {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [refreshingApps, setRefreshingApps] = useState(false);
  const [runningDiag, setRunningDiag] = useState(false);
  const [diagReport, setDiagReport] = useState<VoiceDiagnosticsReport | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    void onSaveSettings({ ...settings, [key]: value });
  };

  const handleDownload = async (id: string) => {
    setDownloadingId(id);
    setStatusMsg(null);
    try {
      const msg = await onDownloadModel(id);
      setStatusMsg(msg);
    } catch (err) {
      setStatusMsg(String(err));
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">Settings</h1>
        <p className="mt-1 text-sm text-[#8A96A8]">
          Configure offline speech models, language, Windows TTS, and privacy controls.
        </p>
      </header>

      {statusMsg && (
        <div className="rounded-lg border border-[#2563EB]/40 bg-[#2563EB]/10 p-3 text-xs text-[#F8FAFC]">
          {statusMsg}
        </div>
      )}

      {/* Language & Voice */}
      <section className="space-y-4 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
          Language &amp; Speech
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[#8A96A8]">
              Command Language Mode
            </label>
            <select
              value={settings.language}
              onChange={(e) =>
                update('language', e.target.value as AppSettings['language'])
              }
              className="w-full rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-2 text-sm text-[#F8FAFC]"
            >
              <option value="auto">Auto (English + Telugu + Tenglish)</option>
              <option value="en">English Only</option>
              <option value="te">Telugu (తెలుగు)</option>
              <option value="te-en">Telugu-English Mixed (Tenglish)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#8A96A8]">
              Microphone Input Device
            </label>
            <select
              value={settings.microphoneDevice}
              onChange={(e) => update('microphoneDevice', e.target.value)}
              className="w-full rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-2 text-sm text-[#F8FAFC]"
            >
              <option value="default">System Default Microphone</option>
              {audioDevices.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name} {d.is_default ? '(Default)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#8A96A8]">
              Windows SAPI TTS Speech Rate ({settings.ttsRate})
            </label>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={-3}
                max={4}
                step={1}
                value={settings.ttsRate}
                onChange={(e) => update('ttsRate', Number(e.target.value))}
                className="flex-1 accent-[#2563EB]"
              />
              <button
                type="button"
                onClick={() =>
                  onTestTts('LUNIP local voice feedback is active.', settings.ttsRate)
                }
                className="flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#07090F] px-2.5 py-1.5 text-xs text-[#2563EB]"
              >
                <Volume2 className="h-3.5 w-3.5" /> Test
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-2.5">
            <div>
              <div className="text-xs font-medium text-[#F8FAFC]">
                Spoken Voice Feedback (TTS)
              </div>
              <div className="text-[11px] text-[#8A96A8]">
                Speak command results using Windows SAPI
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.ttsEnabled}
              onChange={(e) => update('ttsEnabled', e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-2.5">
            <div>
              <div className="text-xs font-medium text-[#F8FAFC]">
                Continuous Voice Mode
              </div>
              <div className="text-[11px] text-[#8A96A8]">
                Listen and execute safe voice commands automatically (default OFF)
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.continuousVoiceMode}
              onChange={(e) => update('continuousVoiceMode', e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
          </div>
        </div>
      </section>

      {/* SECTION A — Voice Activation */}
      <section className="space-y-4 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Voice Activation
            </h2>
            <p className="text-xs text-[#8A96A8]">
              Talk to LUNIP hands-free using the wake phrase &ldquo;Hey Luni&rdquo;.
            </p>
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ${
              wakeWordStatus?.mode === 'listening'
                ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#38BDF8]'
                : wakeWordStatus?.mode === 'speaking'
                ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37]'
                : wakeWordStatus?.mode === 'standby'
                ? 'border-[#2563EB]/60 bg-[#2563EB]/15 text-[#3B82F6]'
                : wakeWordStatus?.mode === 'error'
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-400'
                : 'border-[#1E293B] bg-[#07090F] text-[#8A96A8]'
            }`}
          >
            {(wakeWordStatus?.mode || 'muted').toUpperCase()}
          </span>
        </div>

        <div className="text-xs text-[#8A96A8]">
          {wakeWordStatus?.mode === 'standby'
            ? 'STANDBY: Local wake-word detector owns microphone capture (0.6s RAM pre-roll).'
            : wakeWordStatus?.mode === 'listening'
            ? 'LISTENING: Active speech recognition owns microphone capture.'
            : wakeWordStatus?.mode === 'speaking'
            ? 'SPEAKING: Voice output is active with feedback protection.'
            : wakeWordStatus?.mode === 'error'
            ? `ERROR: ${wakeWordStatus.lastError || 'Microphone or wake-word engine error.'}`
            : 'MUTED: All microphone monitoring is completely stopped.'}
        </div>

        <div className="space-y-3 border-t border-[#1E293B] pt-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-[#F8FAFC]">Enable Hey Luni</div>
              <div className="text-xs text-[#8A96A8]">
                Allow LUNIP to detect the wake phrase locally.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.wakeWordEnabled}
              onChange={(e) => update('wakeWordEnabled', e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-[#F8FAFC]">
                Start LUNIP with Windows
              </div>
              <div className="text-xs text-[#8A96A8]">
                Automatically start LUNIP after you sign in to Windows.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.launchOnStartup}
              onChange={(e) => update('launchOnStartup', e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-[#F8FAFC]">Run in Background</div>
              <div className="text-xs text-[#8A96A8]">
                Keep LUNIP running in the system tray when the main window is closed. Use Tray &rarr; Exit LUNIP to quit completely.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.runInBackground}
              onChange={(e) => update('runInBackground', e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-[#F8FAFC]">
                Start in Floating Mode
              </div>
              <div className="text-xs text-[#8A96A8]">
                Show the floating LUNI assistant when the application starts, if enabled.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.startInFloatingMode}
              onChange={(e) => update('startInFloatingMode', e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
          </div>
        </div>
      </section>

      {/* SECTION B — Wake Word Settings */}
      <section className="space-y-4 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Wake Word Settings
            </h2>
            <p className="text-xs text-[#8A96A8]">
              Wake Phrase: <span className="font-semibold text-[#F8FAFC]">Hey Luni</span> •{' '}
              {wakeWordStatus?.modelAvailable
                ? 'Model installed & ready (sherpa-onnx C-API)'
                : 'Model missing — run scripts/setup-wakeword.ps1'}
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                const msg = await onTestWakeWord();
                setStatusMsg(msg);
              } catch (err) {
                setStatusMsg(String(err));
              }
            }}
            className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:opacity-90"
          >
            Test Wake Word
          </button>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-[#8A96A8]">
            <span>
              Detection Sensitivity:{' '}
              <strong className="text-[#F8FAFC]">
                {settings.wakeWordSensitivity < 0.4
                  ? 'Low'
                  : settings.wakeWordSensitivity > 0.7
                  ? 'High'
                  : 'Balanced'}
              </strong>{' '}
              ({settings.wakeWordSensitivity.toFixed(2)})
            </span>
            <span>Higher sensitivity may increase false activations</span>
          </div>
          <input
            type="range"
            min={0.15}
            max={0.95}
            step={0.05}
            value={settings.wakeWordSensitivity}
            onChange={(e) => update('wakeWordSensitivity', Number(e.target.value))}
            className="w-full accent-[#2563EB]"
          />
          <div className="mt-1 flex justify-between text-[10px] text-[#8A96A8]">
            <span>Low</span>
            <span>Balanced</span>
            <span>High</span>
          </div>
        </div>
      </section>

      {/* SECTION C — Microphone Settings */}
      <section className="space-y-4 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Microphone Settings
            </h2>
            <p className="text-xs text-[#8A96A8]">
              Active device: {wakeWordStatus?.activeDevice || settings.microphoneDevice || 'Default'}
              {wakeWordStatus?.sampleRate ? ` • ${wakeWordStatus.sampleRate} Hz (${wakeWordStatus.channels} ch, ${wakeWordStatus.sampleFormat})` : ''} • Global shortcut: Ctrl + Shift + M
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onRefreshMicDevices()}
              className="flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#2563EB]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh Devices</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const msg = await onTestMicrophone();
                  setStatusMsg(msg);
                } catch (err) {
                  setStatusMsg(String(err));
                }
              }}
              className="rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#2563EB]"
            >
              Test Microphone
            </button>
            <button
              type="button"
              onClick={() => void onToggleMicMute(!(wakeWordStatus?.muted ?? false))}
              className="flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#2563EB]"
            >
              {wakeWordStatus?.muted ? (
                <>
                  <Mic className="h-3.5 w-3.5 text-[#38BDF8]" />
                  <span>Unmute Microphone</span>
                </>
              ) : (
                <>
                  <MicOff className="h-3.5 w-3.5 text-rose-400" />
                  <span>Mute Microphone</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#8A96A8]">
            <span>Live Input Level</span>
            <span>
              {Math.round((wakeWordStatus?.inputLevel || 0) * 100)}% • RMS {(wakeWordStatus?.rmsLevel || 0).toFixed(4)} • Peak {(wakeWordStatus?.peakLevel || 0).toFixed(4)}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#07090F]">
            <div
              className="h-full bg-[#38BDF8] transition-all duration-75"
              style={{ width: `${Math.round((wakeWordStatus?.inputLevel || 0) * 100)}%` }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-[#8A96A8] sm:grid-cols-4">
            <div>Callbacks: <span className="text-[#F8FAFC]">{wakeWordStatus?.callbackCount ?? 0}</span></div>
            <div>Frames: <span className="text-[#F8FAFC]">{wakeWordStatus?.framesReceived ?? 0}</span></div>
            <div>Sherpa Chunks: <span className="text-[#F8FAFC]">{wakeWordStatus?.sherpaChunksFed ?? 0}</span></div>
            <div>
              Last Callback:{' '}
              <span className="text-[#F8FAFC]">
                {wakeWordStatus?.lastCallbackMs
                  ? new Date(wakeWordStatus.lastCallbackMs).toLocaleTimeString()
                  : '—'}
              </span>
            </div>
          </div>
          {wakeWordStatus?.lastDetectionKeyword && (
            <div className="text-[11px] text-[#38BDF8]">
              Last wake-word detection: {wakeWordStatus.lastDetectionKeyword} ({wakeWordStatus.lastDetectionMs ? new Date(wakeWordStatus.lastDetectionMs).toLocaleTimeString() : ''})
            </div>
          )}
          {detailedMicDevices.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-[#1E293B] pt-2 text-[11px] text-[#8A96A8]">
              {detailedMicDevices.map((d) => (
                <div key={d.name} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#F8FAFC]">
                    {d.name} {d.isDefault ? '(Default)' : ''}
                  </span>
                  <span>{d.supportedSampleRates} • {d.supportedChannels} • {d.supportedFormats} • {d.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SECTION D — Voice Session */}
      <section className="space-y-3 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
          Voice Session
        </h2>
        <div>
          <label className="mb-1 block text-xs text-[#8A96A8]">
            Voice Session Timeout ({settings.voiceSessionTimeoutSec}s) — Maximum time LUNIP waits for your command after &ldquo;Hey Luni&rdquo; before returning to standby.
          </label>
          <input
            type="range"
            min={5}
            max={30}
            step={1}
            value={settings.voiceSessionTimeoutSec}
            onChange={(e) => update('voiceSessionTimeoutSec', Number(e.target.value))}
            className="w-full accent-[#2563EB]"
          />
        </div>
        <div className="grid grid-cols-1 gap-2 text-xs text-[#8A96A8] sm:grid-cols-2">
          <div>
            Speech Recognition:{' '}
            <span className="text-[#F8FAFC]">{voiceStatus?.readiness_message || 'Checking...'}</span>
          </div>
          <div>
            Windows SAPI TTS:{' '}
            <span className="text-[#F8FAFC]">{voiceStatus?.tts_available ? 'Ready' : 'Unavailable'}</span>
          </div>
          <div>
            End Conversation: <span className="text-[#F8FAFC]">&ldquo;Goodbye Luni&rdquo; / &ldquo;Stop listening&rdquo;</span>
          </div>
          <div>
            Standby Behaviour: <span className="text-[#F8FAFC]">Auto-returns to Hey Luni standby</span>
          </div>
        </div>
      </section>

      {/* SECTION E — Privacy & Voice System Diagnostics */}
      <section className="space-y-4 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#D4AF37]" />
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Privacy &amp; Voice System Check
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={runningDiag}
              onClick={async () => {
                setRunningDiag(true);
                try {
                  const rep = await onRunDiagnostics();
                  setDiagReport(rep);
                } finally {
                  setRunningDiag(false);
                }
              }}
              className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] disabled:opacity-50"
            >
              <Activity className="h-3.5 w-3.5" />
              <span>{runningDiag ? 'Checking...' : 'Run Voice System Check'}</span>
            </button>
          </div>
        </div>

        <ul className="space-y-1 text-xs text-[#8A96A8]">
          <li>• Wake-word detection happens 100% locally on your PC.</li>
          <li>• No continuous audio recording is saved to disk.</li>
          <li>• Standby audio is never sent to cloud AI services.</li>
          <li>• Microphone monitoring can be disabled immediately via Mute or Ctrl + Shift + M.</li>
        </ul>

        {wakeWordStatus && (
          <div className="text-xs text-[#8A96A8]">
            Standby Footprint: CPU {wakeWordStatus.cpuUsagePercent}% • RAM {wakeWordStatus.memoryMb} MB
          </div>
        )}

        {diagReport && (
          <div className="space-y-2 border-t border-[#1E293B] pt-3">
            <div className="text-xs font-semibold text-[#F8FAFC]">
              Diagnostics Result:{' '}
              <span
                className={
                  diagReport.overall === 'passed'
                    ? 'text-[#38BDF8]'
                    : diagReport.overall === 'warning'
                    ? 'text-[#D4AF37]'
                    : 'text-rose-400'
                }
              >
                {diagReport.overall.toUpperCase()}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {diagReport.checks.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-[#1E293B] bg-[#07090F] p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between font-medium text-[#F8FAFC]">
                    <span>{c.name}</span>
                    {c.status === 'passed' ? (
                      <span className="flex items-center gap-1 text-[#38BDF8]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Passed
                      </span>
                    ) : c.status === 'warning' ? (
                      <span className="flex items-center gap-1 text-[#D4AF37]">
                        <AlertTriangle className="h-3.5 w-3.5" /> Warning
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-rose-400">
                        <XCircle className="h-3.5 w-3.5" /> Failed
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[#8A96A8]">{c.detail}</p>
                  {c.fix && (
                    <p className="mt-1 text-[11px] text-[#D4AF37]">Fix: {c.fix}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <details className="rounded-lg border border-[#1E293B] bg-[#07090F] p-3">
          <summary className="cursor-pointer select-none text-xs font-semibold text-[#F8FAFC]">
            Developer Diagnostics (Sherpa-ONNX Streaming KWS)
          </summary>
          <div className="mt-3 grid grid-cols-1 gap-2 text-[11px] text-[#8A96A8] sm:grid-cols-2">
            <div>
              Sherpa Init Status:{' '}
              <span className={wakeWordStatus?.sherpaInitialized ? 'text-[#38BDF8]' : 'text-amber-400'}>
                {wakeWordStatus?.sherpaInitialized ? 'Initialized (in-process)' : 'Not initialized'}
              </span>
            </div>
            <div>
              Audio Sample Rate:{' '}
              <span className="text-[#F8FAFC]">
                {wakeWordStatus?.sampleRate ? `${wakeWordStatus.sampleRate} Hz (${wakeWordStatus.channels}ch, ${wakeWordStatus.sampleFormat || 'f32'})` : '—'}
              </span>
            </div>
            <div>
              Input RMS / Peak:{' '}
              <span className="text-[#F8FAFC]">
                {(wakeWordStatus?.rmsLevel ?? 0).toFixed(4)} / {(wakeWordStatus?.peakLevel ?? 0).toFixed(4)}
              </span>
            </div>
            <div>
              Chunks Accepted:{' '}
              <span className="text-[#F8FAFC]">{wakeWordStatus?.sherpaChunksFed ?? 0}</span>
            </div>
            <div>
              Decoder Invocations:{' '}
              <span className="text-[#F8FAFC]">{wakeWordStatus?.decoderInvocations ?? 0}</span>
            </div>
            <div>
              Last Inference Timestamp:{' '}
              <span className="text-[#F8FAFC]">
                {wakeWordStatus?.lastInferenceMs
                  ? new Date(wakeWordStatus.lastInferenceMs).toLocaleTimeString()
                  : '—'}
              </span>
            </div>
            <div>
              Last Detected Keyword:{' '}
              <span className="text-[#38BDF8]">
                {wakeWordStatus?.lastDetectionKeyword || '—'}
              </span>
            </div>
            <div>
              Keyword Confidence:{' '}
              <span className="text-[#F8FAFC]">Not exposed by sherpa-onnx C-API</span>
            </div>
            <div className="sm:col-span-2 break-all">
              Model Path: <span className="text-[#F8FAFC]">{wakeWordStatus?.modelPath || '—'}</span>
            </div>
            <div className="sm:col-span-2 break-all">
              Keywords File: <span className="text-[#F8FAFC]">{wakeWordStatus?.keywordsFilePath || '—'}</span>
            </div>
            <div className="sm:col-span-2 break-all">
              Model Config: <span className="text-[#F8FAFC]">{wakeWordStatus?.modelConfigSummary || '—'}</span>
            </div>
            <div className="sm:col-span-2 break-all">
              Last Recognition Result: <span className="text-[#F8FAFC]">{wakeWordStatus?.lastRecognitionResult || '—'}</span>
            </div>
            <div className="sm:col-span-2 break-all">
              Recognition Errors:{' '}
              <span className={wakeWordStatus?.lastError ? 'text-rose-400' : 'text-[#F8FAFC]'}>
                {wakeWordStatus?.lastError || 'None'}
              </span>
            </div>
          </div>
        </details>
      </section>

      {/* Local Whisper Models */}
      <section className="space-y-4 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Offline Speech Models (Whisper.cpp)
            </h2>
            <p className="text-xs text-[#8A96A8]">
              Status: <span className="text-[#2563EB]">{voiceStatus?.readiness_message || 'Checking...'}</span> • Models dir: {voiceStatus?.models_dir || 'data/models'}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {(voiceStatus?.available_models || []).map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1E293B] bg-[#07090F] p-3"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-[#F8FAFC]">
                  <span>{m.name}</span>
                  {settings.whisperModel === m.id && (
                    <span className="rounded bg-[#2563EB]/15 px-2 py-0.5 text-[10px] text-[#2563EB]">
                      Active
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-[#8A96A8]">
                  {m.languages} • {m.size_mb} MB • {m.license}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {m.installed ? (
                  <>
                    <span className="flex items-center gap-1 text-xs text-[#2563EB]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Installed
                    </span>
                    <button
                      onClick={() => update('whisperModel', m.id)}
                      className="rounded border border-[#1E293B] px-2.5 py-1 text-xs text-[#F8FAFC] hover:border-[#2563EB]"
                    >
                      Select
                    </button>
                  </>
                ) : (
                  <button
                    disabled={downloadingId === m.id}
                    onClick={() => handleDownload(m.id)}
                    className="flex items-center gap-1.5 rounded bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {downloadingId === m.id ? 'Downloading...' : 'Download'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Installed Applications Discovery */}
      <section className="space-y-4 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Installed Applications
            </h2>
            <p className="text-xs text-[#8A96A8]">
              Discovered applications:{' '}
              <span className="font-semibold text-[#2563EB]">
                {discoverySummary?.totalCount ?? 0}
              </span>
              {discoverySummary?.lastRefreshedAt && (
                <>
                  {' '}
                  • Last refresh:{' '}
                  {new Date(discoverySummary.lastRefreshedAt).toLocaleString()}
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={refreshingApps}
            onClick={async () => {
              setRefreshingApps(true);
              try {
                await onRefreshApps();
              } finally {
                setRefreshingApps(false);
              }
            }}
            className="flex items-center gap-2 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] hover:opacity-90 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingApps ? 'animate-spin' : ''}`} />
            <span>
              {refreshingApps ? 'Refreshing...' : 'Refresh Installed Applications'}
            </span>
          </button>
        </div>

        {discoverySummary && Object.keys(discoverySummary.bySource).length > 0 && (
          <div className="flex flex-wrap gap-2 text-[11px]">
            {Object.entries(discoverySummary.bySource).map(([src, count]) => (
              <span
                key={src}
                className="rounded-md border border-[#1E293B] bg-[#07090F] px-2.5 py-1 text-[#8A96A8]"
              >
                {src}: <strong className="text-[#F8FAFC]">{count}</strong>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Privacy & System Preferences */}
      <section className="space-y-3 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
          Privacy &amp; Preferences
        </h2>

        <div className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-2.5">
          <div>
            <div className="text-xs font-medium text-[#F8FAFC]">
              Desktop Notifications
            </div>
            <div className="text-[11px] text-[#8A96A8]">
              Notify when workflows or background tasks complete
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.notificationsEnabled}
            onChange={(e) => update('notificationsEnabled', e.target.checked)}
            className="h-4 w-4 accent-[#2563EB]"
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-2.5">
          <div>
            <div className="text-xs font-medium text-[#F8FAFC]">
              Offline Privacy Guarantee
            </div>
            <div className="text-[11px] text-[#8A96A8]">
              Telemetry is permanently disabled by default. Audio never leaves this PC.
            </div>
          </div>
          <span className="rounded bg-[#2563EB]/15 px-2 py-0.5 text-[11px] font-medium text-[#2563EB]">
            Enforced
          </span>
        </div>
      </section>

      {/* About LUNIP */}
      <section className="space-y-3 rounded-xl border border-[#1E293B] bg-[#0E1422] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              LUNIP — Intelligent Desktop Agent
            </h2>
            <p className="mt-0.5 text-xs text-[#3B82F6]">
              Intelligence, Within Reach.
            </p>
          </div>
          <span className="rounded-full border border-[#D4AF37]/40 bg-[#07090F] px-3 py-1 text-[11px] font-medium text-[#D4AF37]">
            v0.3.3 • A product by InternLink
          </span>
        </div>
        <div className="flex flex-wrap gap-3 pt-1 text-xs text-[#8A96A8]">
          <span><strong className="text-[#F8FAFC]">L</strong> — Learn</span>
          <span>•</span>
          <span><strong className="text-[#F8FAFC]">U</strong> — Understand</span>
          <span>•</span>
          <span><strong className="text-[#F8FAFC]">N</strong> — Navigate</span>
          <span>•</span>
          <span><strong className="text-[#F8FAFC]">I</strong> — Interact</span>
          <span>•</span>
          <span><strong className="text-[#F8FAFC]">P</strong> — Perform</span>
        </div>
      </section>
    </div>
  );
};
