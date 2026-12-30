import { invoke } from '@tauri-apps/api/core';
import type {
  ActivityLogEntry,
  AppRegistryEntry,
  AppSettings,
  CommandExecutionResult,
  DiscoverySummary,
  ParsedCommand,
  PermissionRule,
  AudioTelemetry,
  MicrophoneDeviceInfo,
  SystemMetrics,
  VoiceDiagnosticsReport,
  WakeWordStatus,
  WorkflowDefinition,
} from '@avesya/shared';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function fetchSystemMetrics(): Promise<SystemMetrics> {
  return invoke<SystemMetrics>('get_system_metrics');
}

export async function executeParsedCommand(
  parsed: ParsedCommand,
  source: 'text' | 'voice' | 'workflow' | 'shortcut' = 'text',
  confirmed = false
): Promise<CommandExecutionResult> {
  return invoke<CommandExecutionResult>('execute_command', {
    request: {
      raw_text: parsed.rawText,
      normalized_text: parsed.normalizedText,
      detected_language: parsed.detectedLanguage,
      intent: parsed.intent,
      category: parsed.category,
      entities: parsed.entities,
      source,
      confirmed,
    },
  });
}

export async function confirmPendingCommand(
  token: string,
  approved: boolean
): Promise<CommandExecutionResult> {
  return invoke<CommandExecutionResult>('confirm_command', { token, approved });
}

export async function waitForWindow(query: string, timeoutMs = 5000): Promise<boolean> {
  return invoke<boolean>('wait_for_window', { query, timeoutMs });
}

export async function fetchActivityLogs(limit = 100): Promise<ActivityLogEntry[]> {
  return invoke<ActivityLogEntry[]>('get_activity_logs', { limit });
}

export async function clearActivityLogs(): Promise<void> {
  return invoke<void>('clear_activity_logs');
}

export async function fetchWorkflows(): Promise<WorkflowDefinition[]> {
  return invoke<WorkflowDefinition[]>('get_workflows');
}

export async function saveWorkflow(workflow: WorkflowDefinition): Promise<WorkflowDefinition> {
  return invoke<WorkflowDefinition>('save_workflow', { workflow });
}

export async function deleteWorkflow(id: string): Promise<void> {
  return invoke<void>('delete_workflow', { id });
}

export async function toggleWorkflow(id: string, enabled: boolean): Promise<void> {
  return invoke<void>('toggle_workflow', { id, enabled });
}

export interface WorkflowRunReport {
  workflowId: string;
  workflowName: string;
  status: string;
  completedSteps: number;
  totalSteps: number;
  stepLogs: string[];
  error?: string | null;
}

export async function runWorkflow(
  workflowId: string,
  confirmedSensitive = false
): Promise<WorkflowRunReport> {
  return invoke<WorkflowRunReport>('run_workflow_steps', {
    workflowId,
    confirmedSensitive,
  });
}

export async function fetchPermissions(): Promise<PermissionRule[]> {
  return invoke<PermissionRule[]>('get_permissions');
}

export async function updatePermissionPolicy(
  intent: string,
  policy: 'allow' | 'confirm' | 'restrict'
): Promise<void> {
  return invoke<void>('update_permission', { intent, policy });
}

export async function fetchSettings(): Promise<AppSettings> {
  return invoke<AppSettings>('get_settings');
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  return invoke<void>('save_settings', { settings });
}

export async function fetchApplications(): Promise<AppRegistryEntry[]> {
  return invoke<AppRegistryEntry[]>('get_applications');
}

export async function fetchDiscoveredApps(): Promise<DiscoverySummary> {
  return invoke<DiscoverySummary>('get_discovered_apps');
}

export async function refreshDiscoveredApps(): Promise<DiscoverySummary> {
  return invoke<DiscoverySummary>('refresh_discovered_apps_cmd');
}

export interface AudioDeviceInfo {
  name: string;
  is_default: boolean;
}

export interface ModelStatus {
  id: string;
  name: string;
  languages: string;
  size_mb: number;
  license: string;
  installed: boolean;
  valid_size: boolean;
  path: string;
}

export interface VoiceStatus {
  recording: boolean;
  whisper_binary_available: boolean;
  whisper_binary_path?: string | null;
  available_models: ModelStatus[];
  tts_available: boolean;
  models_dir: string;
  readiness_state: 'ready' | 'recording' | 'missing_binary' | 'missing_model';
  readiness_message: string;
}

export async function listAudioDevices(): Promise<AudioDeviceInfo[]> {
  return invoke<AudioDeviceInfo[]>('list_audio_devices');
}

export async function fetchVoiceStatus(): Promise<VoiceStatus> {
  return invoke<VoiceStatus>('get_voice_status');
}

export async function startVoiceRecording(deviceName?: string): Promise<void> {
  return invoke<void>('start_recording', { deviceName: deviceName ?? null });
}

export async function stopVoiceRecordingAndTranscribe(
  modelId?: string,
  language?: string
): Promise<string> {
  return invoke<string>('stop_recording_and_transcribe', {
    modelId: modelId ?? 'ggml-base',
    language: language ?? 'auto',
  });
}

export async function speakLocalText(text: string, rate = 1): Promise<void> {
  return invoke<void>('speak_text', { text, rate });
}

export async function stopSpeaking(): Promise<void> {
  return invoke<void>('stop_speaking');
}

export interface WebResearchSource {
  title: string;
  url: string;
  snippet: string;
}

export interface WebResearchResult {
  success: boolean;
  offline: boolean;
  uncertain: boolean;
  summary: string;
  sources: WebResearchSource[];
  error?: string | null;
}

export interface WeatherResult {
  success: boolean;
  offline: boolean;
  city: string;
  temperature_c?: number | null;
  condition?: string | null;
  wind_kmh?: number | null;
  observed_at?: string | null;
  summary: string;
  sources: WebResearchSource[];
  error?: string | null;
}

export async function researchWeb(query: string): Promise<WebResearchResult> {
  return invoke<WebResearchResult>('research_web_cmd', { query });
}

export async function getWeather(city: string): Promise<WeatherResult> {
  return invoke<WeatherResult>('get_weather_cmd', { city });
}

export async function downloadWhisperModel(modelId: string): Promise<string> {
  return invoke<string>('download_whisper_model', { modelId });
}

export async function verifyModelIntegrity(modelId: string): Promise<string> {
  return invoke<string>('verify_model_integrity', { modelId });
}

export interface ContinuousVoiceEvent {
  state: 'listening' | 'processing' | 'transcript' | 'error' | 'stopped';
  message?: string | null;
  transcript?: string | null;
}

export async function checkMicPermission(): Promise<boolean> {
  return invoke<boolean>('check_mic_permission');
}

export async function startContinuousListening(
  deviceName?: string,
  modelId?: string,
  language?: string
): Promise<void> {
  return invoke<void>('start_continuous_listening', {
    deviceName: deviceName ?? 'default',
    modelId: modelId ?? 'ggml-base',
    language: language ?? 'auto',
  });
}

export async function stopContinuousListening(): Promise<void> {
  return invoke<void>('stop_continuous_listening');
}

export async function getWakeWordStatus(): Promise<WakeWordStatus> {
  return invoke<WakeWordStatus>('get_wakeword_status');
}

export async function configureWakeWord(params: {
  enabled: boolean;
  sensitivity: number;
  sessionTimeoutSec: number;
  deviceName?: string;
  modelId?: string;
  language?: string;
  runInBackground: boolean;
  launchOnStartup: boolean;
}): Promise<WakeWordStatus> {
  return invoke<WakeWordStatus>('configure_wakeword', {
    enabled: params.enabled,
    sensitivity: params.sensitivity,
    sessionTimeoutSec: params.sessionTimeoutSec,
    deviceName: params.deviceName ?? 'default',
    modelId: params.modelId ?? 'ggml-base',
    language: params.language ?? 'auto',
    runInBackground: params.runInBackground,
    launchOnStartup: params.launchOnStartup,
  });
}

export async function setMicMuted(muted: boolean): Promise<WakeWordStatus> {
  return invoke<WakeWordStatus>('set_mic_muted', { muted });
}

export async function cancelWakeWordListening(): Promise<void> {
  return invoke<void>('cancel_wakeword_listening');
}

export async function testWakeWordSetup(): Promise<string> {
  return invoke<string>('test_wakeword_setup');
}

export async function runVoiceDiagnostics(): Promise<VoiceDiagnosticsReport> {
  return invoke<VoiceDiagnosticsReport>('run_voice_diagnostics');
}

export async function testMicrophoneInput(): Promise<string> {
  return invoke<string>('test_microphone_input');
}

export async function listMicrophoneDevices(): Promise<MicrophoneDeviceInfo[]> {
  return invoke<MicrophoneDeviceInfo[]>('list_microphone_devices');
}
