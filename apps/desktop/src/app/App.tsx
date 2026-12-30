import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { TopNav, type NavPage } from '@/components/layout/TopNav';
import { SplashScreen } from '@/components/shared/SplashScreen';
import { FloatingAgent } from '@/components/agent/FloatingAgent';
import type { AgentOrbState } from '@/components/agent/AgentOrb';
import {
  Home,
  type CompoundExecutionProgress,
  type ContinuousVoiceUiState,
  type ExecutionStepProgress,
} from '@/pages/Home';

const Automations = lazy(() =>
  import('@/pages/Automations').then((m) => ({ default: m.Automations }))
);
const Activity = lazy(() =>
  import('@/pages/Activity').then((m) => ({ default: m.Activity }))
);
const Commands = lazy(() =>
  import('@/pages/Commands').then((m) => ({ default: m.Commands }))
);
const Permissions = lazy(() =>
  import('@/pages/Permissions').then((m) => ({ default: m.Permissions }))
);
const Settings = lazy(() =>
  import('@/pages/Settings').then((m) => ({ default: m.Settings }))
);
import {
  checkMicPermission,
  
  clearActivityLogs,
  confirmPendingCommand,
  deleteWorkflow,
  downloadWhisperModel,
  executeParsedCommand,
  fetchActivityLogs,
  fetchDiscoveredApps,
  fetchPermissions,
  fetchSettings,
  fetchSystemMetrics,
  fetchVoiceStatus,
  fetchWorkflows,
  getWakeWordStatus,
  configureWakeWord,
  setMicMuted,
  cancelWakeWordListening,
  testWakeWordSetup,
  runVoiceDiagnostics,
  testMicrophoneInput,
  listMicrophoneDevices,
  isTauriRuntime,
  listAudioDevices,
  refreshDiscoveredApps,
  researchWeb,
  getWeather,
  runWorkflow,
  saveSettings,
  saveWorkflow,
  speakLocalText,
  stopSpeaking,
  startContinuousListening,
  startVoiceRecording,
  stopContinuousListening,
  stopVoiceRecordingAndTranscribe,
  toggleWorkflow,
  updatePermissionPolicy,
  waitForWindow,
  type AudioDeviceInfo,
  type ContinuousVoiceEvent,
  type VoiceStatus,
} from '@/services/tauri';
import {
  parseCommand,
  parseCommandPlan,
  parseWakeWordTranscript,
  routeUserInput,
  ConversationContextManager,
  searchWeb,
  generateAnswer,
  COMMAND_CATALOG,
} from '@avesya/core';
import type {
  ActivityLogEntry,
  AppSettings,
  AudioTelemetry,
  CommandExecutionResult,
  ConversationTurn,
  DiscoverySummary,
  MicrophoneDeviceInfo,
  PermissionRule,
  SystemMetrics,
  WakeWordStatus,
  WorkflowDefinition,
} from '@avesya/shared';

const DEFAULT_SETTINGS: AppSettings = {
  language: 'auto',
  voiceEnabled: true,
  continuousVoiceMode: false,
  ttsEnabled: true,
  ttsRate: 1,
  ttsVoice: 'default',
  microphoneDevice: 'default',
  pushToTalkKey: 'Ctrl+Space',
  wakeWordEnabled: false,
  wakeWordSensitivity: 0.55,
  voiceSessionTimeoutSec: 12,
  micMuteShortcut: 'Ctrl+Shift+M',
  runInBackground: true,
  startInFloatingMode: false,
  whisperModel: 'ggml-base',
  launchOnStartup: false,
  theme: 'dark',
  notificationsEnabled: true,
  telemetryEnabled: false,
  defaultSearchEngine: 'duckduckgo',
};

export const App: React.FC = () => {
  const [showSplash, setShowSplash] = useState(true);
  const [activePage, setActivePage] = useState<NavPage>('home');
  const [commandInput, setCommandInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [voiceStatusText, setVoiceStatusText] = useState('Checking local voice engine...');
  const [lastResult, setLastResult] = useState<CommandExecutionResult | null>(null);
  const [compoundProgress, setCompoundProgress] =
    useState<CompoundExecutionProgress | null>(null);
  const [pendingToken, setPendingToken] = useState<string | null>(null);

  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [permissions, setPermissions] = useState<PermissionRule[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus | null>(null);
  const [audioDevices, setAudioDevices] = useState<AudioDeviceInfo[]>([]);
  const [detailedMicDevices, setDetailedMicDevices] = useState<MicrophoneDeviceInfo[]>([]);
  const [discoverySummary, setDiscoverySummary] = useState<DiscoverySummary | null>(null);
  const [wakeWordStatus, setWakeWordStatus] = useState<WakeWordStatus | null>(null);
  const [continuousState, setContinuousState] =
    useState<ContinuousVoiceUiState>('off');
  const [continuousStatusMessage, setContinuousStatusMessage] = useState(
    'Voice mode disabled.'
  );
  const [floatingMode, setFloatingMode] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [conversationTurns, setConversationTurns] = useState<ConversationTurn[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [agentStatusText, setAgentStatusText] = useState('');
  const [intelligenceOrbState, setIntelligenceOrbState] = useState<AgentOrbState | null>(null);
  const contextManagerRef = useRef(new ConversationContextManager());
  const researchAbortRef = useRef<AbortController | null>(null);
  const lastVoiceExecRef = useRef<{ text: string; at: number }>({
    text: '',
    at: 0,
  });

  const enterFloatingMode = async () => {
    setFloatingMode(true);
    setActivePage('home');
    if (isTauriRuntime()) {
      await invoke('set_floating_mode', {
        floating: true,
        alwaysOnTop,
      }).catch((e) => console.error('Failed to enter floating mode:', e));
    }
  };

  const exitFloatingMode = async () => {
    setFloatingMode(false);
    if (isTauriRuntime()) {
      await invoke('set_floating_mode', {
        floating: false,
        alwaysOnTop: false,
      }).catch((e) => console.error('Failed to exit floating mode:', e));
    }
  };

  const toggleAlwaysOnTop = async () => {
    const next = !alwaysOnTop;
    setAlwaysOnTop(next);
    if (isTauriRuntime()) {
      await invoke('set_floating_mode', {
        floating: true,
        alwaysOnTop: next,
      }).catch(() => undefined);
    }
  };

  const orbState: AgentOrbState = useMemo(() => {
    if (intelligenceOrbState) return intelligenceOrbState;
    if (continuousState === 'error') return 'error';
    if (continuousState === 'executing' || isProcessing) return 'executing';
    if (continuousState === 'processing') return 'thinking';
    if (isListening || continuousState === 'listening') return 'listening';
    if (lastResult && !lastResult.success) return 'error';
    if (lastResult && lastResult.success) return 'success';
    return 'idle';
  }, [intelligenceOrbState, continuousState, isProcessing, isListening, lastResult]);

  const refreshData = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const [m, l, w, p, s, vs, devs, disc, wws, detDevs] = await Promise.all([
        fetchSystemMetrics(),
        fetchActivityLogs(100),
        fetchWorkflows(),
        fetchPermissions(),
        fetchSettings(),
        fetchVoiceStatus(),
        listAudioDevices(),
        fetchDiscoveredApps(),
        getWakeWordStatus().catch(() => null),
        listMicrophoneDevices().catch(() => []),
      ]);
      setMetrics(m);
      setLogs(l);
      setWorkflows(w);
      setPermissions(p);
      setSettings({ ...DEFAULT_SETTINGS, ...s });
      if (s.startInFloatingMode) {
        setFloatingMode(true);
        void invoke('set_floating_mode', { floating: true, alwaysOnTop: true }).catch(() => undefined);
      }
      setVoiceStatus(vs);
      setVoiceStatusText(vs.readiness_message);
      setAudioDevices(devs);
      setDetailedMicDevices(detDevs);
      setDiscoverySummary(disc);
      if (wws) setWakeWordStatus(wws);
    } catch (err) {
      console.error('Failed to load desktop state:', err);
    }
  }, []);

  useEffect(() => {
    void refreshData();
    const interval = setInterval(() => {
      if (isTauriRuntime()) {
        void fetchSystemMetrics().then(setMetrics).catch(() => undefined);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [refreshData]);

  const formatStepLabel = (parsed: ReturnType<typeof parseCommand>): string => {
    switch (parsed.intent) {
      case 'OPEN_APPLICATION':
        return `Opening ${parsed.entities.application || 'application'}...`;
      case 'WEB_SEARCH':
        return `Searching for ${parsed.entities.query || 'query'}...`;
      case 'OPEN_WEBSITE':
        return `Navigating to ${parsed.entities.url || 'website'}...`;
      case 'WRITE_NOTE':
        return `Writing note in Notepad...`;
      default:
        return `Running ${parsed.intent}...`;
    }
  };

  const speakAnswer = useCallback(
    async (text: string) => {
      if (!settings.ttsEnabled || !isTauriRuntime() || !text.trim()) return;
      setIsSpeaking(true);
      try {
        await speakLocalText(text, settings.ttsRate);
      } catch {
        // Ignore TTS playback errors so answers still display cleanly
      } finally {
        setIsSpeaking(false);
      }
    },
    [settings.ttsEnabled, settings.ttsRate]
  );

  const handleStopSpeaking = useCallback(async () => {
    setIsSpeaking(false);
    if (isTauriRuntime()) {
      await stopSpeaking().catch(() => undefined);
    }
  }, []);

  const handleClearConversation = useCallback(() => {
    contextManagerRef.current.clear();
    setConversationTurns([]);
    setLastResult(null);
    setCompoundProgress(null);
    setAgentStatusText('');
  }, []);

  const handleExecuteCommand = async (
    text: string,
    source: 'text' | 'voice' = 'text'
  ) => {
    researchAbortRef.current?.abort();
    const controller = new AbortController();
    researchAbortRef.current = controller;

    setIsProcessing(true);
    setPendingToken(null);
    setCompoundProgress(null);
    setIntelligenceOrbState('understanding');
    setAgentStatusText('Understanding question...');
    try {
      const decision = routeUserInput(text, contextManagerRef.current);

      if (decision.kind === 'ANSWER') {
        const ctx = contextManagerRef.current;
        ctx.addTurn({
          role: 'user',
          text,
          category: decision.category,
        });
        ctx.addTurn({
          role: 'assistant',
          text: decision.payload.answer,
          category: decision.category,
          sources: decision.payload.sources,
          answerStatus: decision.payload.answerStatus ?? 'local',
          topic: decision.payload.topic,
        });
        setConversationTurns(ctx.getTurns());
        setLastResult({
          id: `ans-${Date.now()}`,
          success: true,
          intent: decision.category,
          message: decision.payload.answer,
          durationMs: 0,
          timestamp: new Date().toISOString(),
        });
        setCommandInput('');
        setIntelligenceOrbState('speaking');
        setAgentStatusText('Preparing your answer...');
        await speakAnswer(decision.payload.spokenText || decision.payload.answer);
        return;
      }

      if (decision.kind === 'NEEDS_RESEARCH') {
        setIntelligenceOrbState('researching');
        setAgentStatusText(decision.statusMessage);
        const ctx = contextManagerRef.current;
        ctx.addTurn({
          role: 'user',
          text,
          category: decision.category,
        });

        if (!isTauriRuntime()) {
          const previewMsg =
            'Browser preview mode: launch via Tauri desktop runtime for live web research and weather.';
          ctx.addTurn({
            role: 'assistant',
            text: previewMsg,
            category: decision.category,
          });
          setConversationTurns(ctx.getTurns());
          setLastResult({
            id: `preview-${Date.now()}`,
            success: false,
            intent: decision.category,
            message: previewMsg,
            durationMs: 0,
            timestamp: new Date().toISOString(),
          });
          return;
        }

        if (decision.category === 'WEATHER') {
          const w = await getWeather(decision.city || '');
          ctx.addTurn({
            role: 'assistant',
            text: w.summary,
            category: 'WEATHER',
            sources: w.sources,
            answerStatus: w.offline ? 'offline' : 'researched',
            topic: decision.city || 'weather',
          });
          setConversationTurns(ctx.getTurns());
          setLastResult({
            id: `weather-${Date.now()}`,
            success: w.success,
            intent: 'WEATHER',
            message: w.summary,
            durationMs: 0,
            timestamp: new Date().toISOString(),
          });
          setCommandInput('');
          setIntelligenceOrbState('speaking');
          await speakAnswer(w.summary);
          return;
        }

        let offlineDetected = false;
        const researchCtx = await searchWeb(decision.query, {
          signal: controller.signal,
          onProgress: (msg) => setAgentStatusText(msg),
          providers: [
            {
              id: 'tauri-multi-provider',
              name: 'Tauri Web Research',
              search: async (q) => {
                const res = await researchWeb(q);
                if (res.offline) {
                  offlineDetected = true;
                  throw new Error('OFFLINE');
                }
                if (!res.success && !res.summary) {
                  return [];
                }
                const mapped = (res.sources || []).map((s, idx) => ({
                  title: s.title,
                  url: s.url,
                  snippet: idx === 0 ? res.summary : s.snippet || '',
                  domain: '',
                  score: 0,
                }));
                if (mapped.length === 0 && res.summary) {
                  mapped.push({
                    title: q,
                    url: `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
                    snippet: res.summary,
                    domain: 'duckduckgo.com',
                    score: 0,
                  });
                }
                return mapped;
              },
            },
          ],
          checkConnectivity: async () => !offlineDetected,
        });

        if (researchCtx.errorKind === 'CANCELLED') {
          return;
        }

        const answerPayload = generateAnswer(text, researchCtx);
        ctx.addTurn({
          role: 'assistant',
          text: answerPayload.answer,
          category: decision.category,
          sources: answerPayload.sources,
          answerStatus: answerPayload.answerStatus,
          topic: decision.query,
        });
        setConversationTurns(ctx.getTurns());
        setLastResult({
          id: `research-${Date.now()}`,
          success: !answerPayload.uncertain,
          intent: decision.category,
          message: answerPayload.answer,
          durationMs: 0,
          timestamp: new Date().toISOString(),
        });
        setCommandInput('');
        setIntelligenceOrbState('speaking');
        setAgentStatusText('Answer ready.');
        await speakAnswer(answerPayload.spokenText || answerPayload.answer);
        return;
      }

      setIntelligenceOrbState('executing');
      setAgentStatusText(decision.statusMessage);
      const plan = decision.plan ?? parseCommandPlan(text);
      if (!isTauriRuntime()) {
        setLastResult({
          id: 'preview',
          success: false,
          intent: plan.steps[0]?.intent || 'UNKNOWN',
          message:
            'Browser preview mode: launch via Tauri desktop runtime to execute real Windows commands.',
          durationMs: 0,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (plan.type === 'SINGLE') {
        const parsed = plan.steps[0];
        const res = await executeParsedCommand(parsed, source, false);
        setLastResult(res);
        if (res.requiresConfirmation && res.confirmationToken) {
          setPendingToken(res.confirmationToken);
        }
        if (settings.ttsEnabled && res.spokenResponse) {
          void speakLocalText(res.spokenResponse, settings.ttsRate).catch(() => undefined);
        }
        setCommandInput('');
        await refreshData();
        return;
      }

      // Sequential Compound Execution
      const progressSteps: ExecutionStepProgress[] = plan.steps.map((s) => ({
        label: formatStepLabel(s),
        status: 'pending',
      }));
      setCompoundProgress({
        understood: text,
        steps: progressSteps,
      });

      for (let i = 0; i < plan.steps.length; i++) {
        const step = plan.steps[i];
        progressSteps[i] = { ...progressSteps[i], status: 'running' };
        setCompoundProgress({ understood: text, steps: [...progressSteps] });

        if (step.intent === 'UNKNOWN') {
          progressSteps[i] = {
            ...progressSteps[i],
            status: 'failed',
            detail: `Unrecognized step: "${step.rawText}"`,
          };
          setCompoundProgress({
            understood: text,
            steps: [...progressSteps],
            summary: `Step ${i + 1} failed: unrecognized command.`,
            failed: true,
          });
          return;
        }

        const res = await executeParsedCommand(step, source, false);
        if (res.requiresConfirmation && res.confirmationToken) {
          setPendingToken(res.confirmationToken);
          setLastResult(res);
          progressSteps[i] = {
            ...progressSteps[i],
            status: 'failed',
            detail: 'Confirmation required before continuing.',
          };
          setCompoundProgress({
            understood: text,
            steps: [...progressSteps],
            summary: `Paused at step ${i + 1} for confirmation.`,
            failed: true,
          });
          return;
        }

        if (!res.success) {
          progressSteps[i] = {
            ...progressSteps[i],
            status: 'failed',
            detail: res.message,
          };
          setCompoundProgress({
            understood: text,
            steps: [...progressSteps],
            summary: `Step ${i + 1} failed: ${res.message}`,
            failed: true,
          });
          await refreshData();
          return;
        }

        progressSteps[i] = {
          ...progressSteps[i],
          status: 'done',
          detail: res.message,
        };
        setCompoundProgress({ understood: text, steps: [...progressSteps] });

        // Wait for browser window to become available before running next step
        if (
          step.intent === 'OPEN_APPLICATION' &&
          (step.entities.application === 'chrome' || step.entities.application === 'edge') &&
          i + 1 < plan.steps.length
        ) {
          await waitForWindow(step.entities.application, 5000).catch(() => false);
        }
      }

      setCompoundProgress({
        understood: text,
        steps: [...progressSteps],
        summary: 'All steps completed successfully.',
        failed: false,
      });
      setCommandInput('');
      await refreshData();
    } catch (err) {
      setLastResult({
        id: 'err',
        success: false,
        intent: 'UNKNOWN',
        message: String(err),
        error: String(err),
        durationMs: 0,
        timestamp: new Date().toISOString(),
      });
    } finally {
      setIsProcessing(false);
      setIntelligenceOrbState(null);
      setAgentStatusText('');
      if (settings.continuousVoiceMode) {
        setContinuousState('listening');
        setContinuousStatusMessage('Listening for commands.');
      }
    }
  };

  const handleConfirmAction = async (approved: boolean) => {
    if (!pendingToken) return;
    setIsProcessing(true);
    try {
      const res = await confirmPendingCommand(pendingToken, approved);
      setPendingToken(null);
      setLastResult(res);
      await refreshData();
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleContinuous = async () => {
    const nextEnabled = !settings.continuousVoiceMode;
    const nextSettings: AppSettings = {
      ...settings,
      continuousVoiceMode: nextEnabled,
    };
    setSettings(nextSettings);

    if (!isTauriRuntime()) {
      setContinuousState(nextEnabled ? 'error' : 'off');
      setContinuousStatusMessage(
        nextEnabled
          ? 'Continuous Voice Mode requires the Windows Tauri desktop runtime.'
          : 'Voice mode disabled.'
      );
      return;
    }

    await saveSettings(nextSettings).catch(() => undefined);

    if (!nextEnabled) {
      await stopContinuousListening().catch(() => undefined);
      setContinuousState('off');
      setContinuousStatusMessage('Voice mode disabled.');
      return;
    }

    try {
      await checkMicPermission();
      await startContinuousListening(
        nextSettings.microphoneDevice,
        nextSettings.whisperModel,
        nextSettings.language
      );
      setContinuousState('listening');
      setContinuousStatusMessage('Listening for commands.');
    } catch (err) {
      setSettings({ ...nextSettings, continuousVoiceMode: false });
      await saveSettings({ ...nextSettings, continuousVoiceMode: false }).catch(
        () => undefined
      );
      setContinuousState('error');
      setContinuousStatusMessage(String(err));
    }
  };

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;

    void listen<ContinuousVoiceEvent>('continuous-voice-event', async (event) => {
      const payload = event.payload;
      if (payload.state === 'listening') {
        setContinuousState('listening');
        setContinuousStatusMessage(payload.message || 'Listening for commands.');
      } else if (payload.state === 'processing') {
        setContinuousState('processing');
        setContinuousStatusMessage(payload.message || 'Understanding your command.');
      } else if (payload.state === 'stopped') {
        setContinuousState('off');
        setContinuousStatusMessage(payload.message || 'Voice mode disabled.');
      } else if (payload.state === 'error') {
        setContinuousState('error');
        setContinuousStatusMessage(payload.message || 'Microphone error.');
      } else if (payload.state === 'transcript' && payload.transcript) {
        const transcript = payload.transcript.trim();
        const now = Date.now();
        if (
          lastVoiceExecRef.current.text.toLowerCase() === transcript.toLowerCase() &&
          now - lastVoiceExecRef.current.at < 3000
        ) {
          return;
        }
        lastVoiceExecRef.current = { text: transcript, at: now };

        const plan = parseCommandPlan(transcript);
        const hasUnknown = plan.steps.some(
          (s) => s.intent === 'UNKNOWN' || s.confidence < 0.7
        );
        if (hasUnknown) {
          setLastResult({
            id: 'voice-ambiguous',
            success: false,
            intent: plan.steps[0]?.intent || 'UNKNOWN',
            message: `Heard "${transcript}", which is not a recognized command. Please repeat.`,
            durationMs: 0,
            timestamp: new Date().toISOString(),
          });
          setContinuousState('listening');
          setContinuousStatusMessage('Listening for commands.');
          return;
        }

        // Safety gate: never auto-execute restricted commands
        const restrictedStep = plan.steps.find(
          (s) => permissions.find((p) => p.intent === s.intent)?.policy === 'restrict'
        );
        if (restrictedStep) {
          setLastResult({
            id: 'voice-restricted',
            success: false,
            intent: restrictedStep.intent,
            message: `Action '${restrictedStep.intent}' is restricted by Permissions.`,
            durationMs: 0,
            timestamp: new Date().toISOString(),
          });
          setContinuousState('listening');
          setContinuousStatusMessage('Listening for commands.');
          return;
        }

        setContinuousState('executing');
        setContinuousStatusMessage(`Running: "${transcript}"`);
        await handleExecuteCommand(transcript, 'voice');
      }
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, [permissions]);

  // Always-On "Hey Luni" Wake-Word & Tray event listeners
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const unlisteners: Array<() => void> = [];

    void listen('wakeword-detected', async () => {
      setShowSplash(false);
      await enterFloatingMode();
      setIntelligenceOrbState('listening');
      setAgentStatusText("Hey! I'm here. What can I do for you?");
      if (settings.ttsEnabled) {
        void speakAnswer("Hey! I'm here. What can I do for you?");
      }
    }).then((fn) => unlisteners.push(fn));

    void listen<string>('wakeword-command-transcript', async (event) => {
      const action = parseWakeWordTranscript(event.payload || '');
      if (action.type === 'WAKE_ONLY') {
        setIntelligenceOrbState('listening');
        setAgentStatusText('Listening for your command...');
        return;
      }
      if (action.type === 'GOODBYE') {
        setIntelligenceOrbState('success');
        setAgentStatusText('Returning to Hey Luni standby.');
        await speakAnswer("Goodbye! I'll be right here when you need me.");
        setIntelligenceOrbState(null);
        setAgentStatusText('');
        return;
      }
      if (action.type === 'STOP_LISTENING') {
        await cancelWakeWordListening().catch(() => undefined);
        setIntelligenceOrbState(null);
        setAgentStatusText('Standby mode.');
        return;
      }
      if (action.type === 'CANCEL') {
        researchAbortRef.current?.abort();
        await handleStopSpeaking();
        await cancelWakeWordListening().catch(() => undefined);
        setIntelligenceOrbState(null);
        setAgentStatusText('Cancelled.');
        return;
      }
      await handleExecuteCommand(action.commandText, 'voice');
    }).then((fn) => unlisteners.push(fn));

    void listen<WakeWordStatus>('wakeword-status-changed', (e) => {
      setWakeWordStatus(e.payload);
    }).then((fn) => unlisteners.push(fn));

    void listen<AudioTelemetry>('wakeword-telemetry', (e) => {
      setWakeWordStatus((prev) =>
        prev
          ? {
              ...prev,
              mode: e.payload.mode,
              inputLevel: e.payload.inputLevel,
              rmsLevel: e.payload.rmsLevel,
              peakLevel: e.payload.peakLevel,
              noiseFloor: e.payload.noiseFloor,
              callbackCount: e.payload.callbackCount,
              framesReceived: e.payload.framesReceived,
              lastCallbackMs: e.payload.lastCallbackMs,
              sherpaChunksFed: e.payload.sherpaChunksFed,
              sherpaInitialized: e.payload.sherpaInitialized,
              decoderInvocations: e.payload.decoderInvocations,
              lastInferenceMs: e.payload.lastInferenceMs,
              lastRecognitionResult: e.payload.lastRecognitionResult,
              keywordsFilePath: e.payload.keywordsFilePath,
              modelConfigSummary: e.payload.modelConfigSummary,
              lastDetectionKeyword: e.payload.lastDetectionKeyword,
              lastDetectionMs: e.payload.lastDetectionMs,
              sampleRate: e.payload.sampleRate,
              channels: e.payload.channels,
              sampleFormat: e.payload.sampleFormat,
              activeDevice: e.payload.activeDevice,
              lastError: e.payload.lastError,
            }
          : prev
      );
    }).then((fn) => unlisteners.push(fn));

    void listen('tray-open-main', () => {
      setShowSplash(false);
      void exitFloatingMode();
    }).then((fn) => unlisteners.push(fn));

    void listen('tray-open-floating', () => {
      setShowSplash(false);
      void enterFloatingMode();
    }).then((fn) => unlisteners.push(fn));

    return () => {
      for (const fn of unlisteners) fn();
    };
  }, [settings.ttsEnabled]);

  const handleToggleVoice = async () => {
    if (!isTauriRuntime()) {
      setVoiceStatusText('Voice capture requires the Windows Tauri desktop runtime.');
      return;
    }

    if (settings.continuousVoiceMode) {
      setVoiceStatusText(
        'Disable Continuous Voice Mode first to use manual push-to-talk.'
      );
      return;
    }

    if (!isListening) {
      try {
        await startVoiceRecording(settings.microphoneDevice);
        setIsListening(true);
        setVoiceStatusText('Listening... Click microphone again to transcribe.');
      } catch (err) {
        setVoiceStatusText(String(err));
      }
    } else {
      setIsListening(false);
      setVoiceStatusText('Transcribing locally with Whisper...');
      setIsProcessing(true);
      try {
        const transcript = await stopVoiceRecordingAndTranscribe(
          settings.whisperModel,
          settings.language
        );
        setCommandInput(transcript);
        setVoiceStatusText(`Heard: "${transcript}"`);
        await handleExecuteCommand(transcript, 'voice');
      } catch (err) {
        setVoiceStatusText(String(err));
      } finally {
        setIsProcessing(false);
      }
    }
  };

  if (floatingMode) {
    const statusLabel =
      agentStatusText ||
      (orbState === 'listening'
        ? 'Listening...'
        : orbState === 'understanding' || orbState === 'thinking'
        ? 'Understanding your question...'
        : orbState === 'researching'
        ? 'Searching the web...'
        : orbState === 'speaking'
        ? 'Speaking...'
        : orbState === 'executing'
        ? 'Executing...'
        : orbState === 'error'
        ? continuousState === 'error'
          ? continuousStatusMessage
          : lastResult?.message || 'Error'
        : 'Ready');

    return (
      <FloatingAgent
        orbState={orbState}
        isSpeaking={isSpeaking}
        statusLabel={statusLabel}
        commandInput={commandInput}
        onCommandInputChange={setCommandInput}
        onExecuteCommand={(t) => void handleExecuteCommand(t, 'text')}
        isListening={isListening || continuousState === 'listening'}
        isProcessing={isProcessing}
        onToggleVoice={() => void handleToggleVoice()}
        continuousEnabled={settings.continuousVoiceMode}
        onToggleContinuous={() => void handleToggleContinuous()}
        alwaysOnTop={alwaysOnTop}
        onToggleAlwaysOnTop={() => void toggleAlwaysOnTop()}
        onExpand={() => void exitFloatingMode()}
        onMinimize={() => {
          if (isTauriRuntime()) void getCurrentWindow().minimize();
        }}
        onClose={() => {
          if (isTauriRuntime()) void getCurrentWindow().close();
        }}
        compoundProgress={compoundProgress}
        lastResult={lastResult}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#07090F] text-[#F8FAFC]">
      <AnimatePresence>
        {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      </AnimatePresence>

      <TopNav
        activePage={activePage}
        onSelect={setActivePage}
        onEnterFloating={() => void enterFloatingMode()}
        hostname={metrics?.hostname}
      />

      <main className="flex-1 overflow-y-auto px-6 py-4 lg:px-10">
        <div className="mx-auto max-w-5xl">
          {activePage === 'home' && (
            <Home
              commandInput={commandInput}
              onCommandInputChange={setCommandInput}
              onExecuteCommand={(t) => void handleExecuteCommand(t, 'text')}
              isListening={isListening}
              isProcessing={isProcessing}
              onToggleVoice={() => void handleToggleVoice()}
              voiceStatusText={voiceStatusText}
              continuousEnabled={settings.continuousVoiceMode}
              continuousState={continuousState}
              continuousStatusMessage={continuousStatusMessage}
              onToggleContinuous={() => void handleToggleContinuous()}
              orbState={orbState}
              lastResult={lastResult}
              compoundProgress={compoundProgress}
              pendingConfirmToken={pendingToken}
              onConfirmAction={(ok) => void handleConfirmAction(ok)}
              metrics={metrics}
              conversationTurns={conversationTurns}
              onClearConversation={handleClearConversation}
              isSpeaking={isSpeaking}
              onStopSpeaking={() => void handleStopSpeaking()}
              agentStatusText={agentStatusText}
            />
          )}
          <Suspense
            fallback={
              <div className="py-12 text-center text-xs text-[#8A96A8]">
                Loading...
              </div>
            }
          >
            {activePage === 'automations' && (
              <Automations
                workflows={workflows}
                onRunWorkflow={async (id, confirmed) => {
                  const report = await runWorkflow(id, confirmed);
                  await refreshData();
                  return report;
                }}
                onToggleWorkflow={async (id, enabled) => {
                  await toggleWorkflow(id, enabled);
                  await refreshData();
                }}
                onSaveWorkflow={async (wf) => {
                  await saveWorkflow(wf);
                  await refreshData();
                }}
                onDeleteWorkflow={async (id) => {
                  await deleteWorkflow(id);
                  await refreshData();
                }}
              />
            )}
            {activePage === 'activity' && (
              <Activity
                logs={logs}
                onClearLogs={async () => {
                  await clearActivityLogs();
                  await refreshData();
                }}
              />
            )}
            {activePage === 'commands' && (
              <Commands
                catalog={COMMAND_CATALOG}
                onRunCommand={(cmd) => {
                  setActivePage('home');
                  void handleExecuteCommand(cmd, 'text');
                }}
              />
            )}
            {activePage === 'permissions' && (
              <Permissions
                permissions={permissions}
                onUpdatePolicy={async (intent, policy) => {
                  await updatePermissionPolicy(intent, policy);
                  await refreshData();
                }}
              />
            )}
            {activePage === 'settings' && (
              <Settings
                settings={settings}
                onSaveSettings={async (next) => {
                  setSettings(next);
                  if (isTauriRuntime()) {
                    await saveSettings(next);
                    const wws = await configureWakeWord({
                      enabled: next.wakeWordEnabled,
                      sensitivity: next.wakeWordSensitivity,
                      sessionTimeoutSec: next.voiceSessionTimeoutSec,
                      deviceName: next.microphoneDevice,
                      modelId: next.whisperModel,
                      language: next.language,
                      runInBackground: next.runInBackground,
                      launchOnStartup: next.launchOnStartup,
                    }).catch(() => null);
                    if (wws) setWakeWordStatus(wws);
                  }
                }}
                voiceStatus={voiceStatus}
                wakeWordStatus={wakeWordStatus}
                onToggleMicMute={async (muted) => {
                  if (isTauriRuntime()) {
                    const wws = await setMicMuted(muted);
                    setWakeWordStatus(wws);
                  }
                }}
                onTestWakeWord={async () => {
                  if (!isTauriRuntime()) return 'Desktop runtime required.';
                  return testWakeWordSetup();
                }}
                onRunDiagnostics={async () => {
                  if (!isTauriRuntime()) {
                    return {
                      overall: 'warning',
                      checks: [
                        {
                          id: 'runtime',
                          name: 'Desktop Runtime',
                          status: 'warning',
                          detail: 'Running in browser preview mode.',
                          fix: 'Launch installed LUNIP desktop app to run hardware diagnostics.',
                        },
                      ],
                      timestamp: new Date().toISOString(),
                    };
                  }
                  return runVoiceDiagnostics();
                }}
                onTestMicrophone={async () => {
                  if (!isTauriRuntime()) return 'Desktop runtime required.';
                  return testMicrophoneInput();
                }}
                detailedMicDevices={detailedMicDevices}
                onRefreshMicDevices={async () => {
                  if (!isTauriRuntime()) return;
                  const [devs, det] = await Promise.all([
                    listAudioDevices(),
                    listMicrophoneDevices().catch(() => []),
                  ]);
                  setAudioDevices(devs);
                  setDetailedMicDevices(det);
                }}
                audioDevices={audioDevices}
                onDownloadModel={async (id) => {
                  const msg = await downloadWhisperModel(id);
                  await refreshData();
                  return msg;
                }}
                onTestTts={async (text, rate) => {
                  await speakLocalText(text, rate);
                }}
                discoverySummary={discoverySummary}
                onRefreshApps={async () => {
                  if (isTauriRuntime()) {
                    const updated = await refreshDiscoveredApps();
                    setDiscoverySummary(updated);
                  }
                }}
              />
            )}
          </Suspense>
        </div>
      </main>
    </div>
  );
};
