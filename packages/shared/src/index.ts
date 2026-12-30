export const BRAND = {
  name: 'LUNIP',
  fullName: 'LUNIP — Intelligent Desktop Agent',
  tagline: 'Intelligence, Within Reach.',
  publisher: 'InternLink',
  colors: {
    midnightNavy: '#0E1422',
    signalTeal: '#2563EB',
    cloudWhite: '#F8FAFC',
    slateGrey: '#8A96A8',
  },
} as const;

export type SupportedLanguage = 'en' | 'te' | 'te-en' | 'auto';

export type IntentCategory =
  | 'applications'
  | 'files'
  | 'browser'
  | 'system'
  | 'voice'
  | 'productivity'
  | 'workflows';

export type IntentName =
  | 'OPEN_APPLICATION'
  | 'CLOSE_APPLICATION'
  | 'SWITCH_WINDOW'
  | 'REFRESH_APPS'
  | 'LIST_APPS'
  | 'FIND_APP'
  | 'OPEN_FOLDER'
  | 'CREATE_FOLDER'
  | 'SEARCH_FILES'
  | 'SEARCH_BY_EXTENSION'
  | 'FIND_RECENT_FILES'
  | 'RENAME_FILE'
  | 'MOVE_FILE'
  | 'COPY_FILE'
  | 'OPEN_FILE'
  | 'DELETE_FILE'
  | 'OPEN_WEBSITE'
  | 'WEB_SEARCH'
  | 'BROWSER_NEW_TAB'
  | 'BROWSER_CLOSE_TAB'
  | 'BROWSER_SWITCH_TAB'
  | 'BROWSER_WORKFLOW'
  | 'VOLUME_UP'
  | 'VOLUME_DOWN'
  | 'VOLUME_SET'
  | 'MUTE'
  | 'UNMUTE'
  | 'TAKE_SCREENSHOT'
  | 'LOCK_COMPUTER'
  | 'BATTERY_STATUS'
  | 'SYSTEM_INFO'
  | 'WINDOW_MINIMIZE'
  | 'WINDOW_MAXIMIZE'
  | 'WIFI_STATUS'
  | 'WIFI_TOGGLE'
  | 'BLUETOOTH_STATUS'
  | 'RUN_WORKFLOW'
  | 'STOP_LISTENING'
  | 'SPEAK_TEXT'
  | 'WRITE_NOTE'
  | 'HELP'
  | 'UNKNOWN';

export type RiskLevel = 'safe' | 'moderate' | 'sensitive';

export type PermissionPolicy = 'allow' | 'confirm' | 'restrict';

export interface ParsedCommand {
  rawText: string;
  normalizedText: string;
  detectedLanguage: 'en' | 'te' | 'te-en';
  intent: IntentName;
  category: IntentCategory;
  entities: Record<string, string>;
  confidence: number;
  matchedPattern?: string;
  requiresConfirmation: boolean;
  riskLevel: RiskLevel;
}

export type QuestionCategory =
  | 'GREETING'
  | 'DATE_TIME'
  | 'CALCULATION'
  | 'GENERAL_KNOWLEDGE'
  | 'EXPLANATION'
  | 'TRANSLATION'
  | 'TEXT_SUMMARIZATION'
  | 'WEB_SEARCH'
  | 'WEATHER'
  | 'SYSTEM_INFORMATION'
  | 'APPLICATION_COMMAND'
  | 'FILE_OPERATION'
  | 'AUTOMATION'
  | 'REMINDER'
  | 'FOLLOW_UP_QUESTION'
  | 'UNKNOWN';

export interface ResearchSource {
  title: string;
  url: string;
  snippet?: string;
}

export type AnswerSourceStatus = 'local' | 'researched' | 'cached' | 'offline';

export interface ResearchSearchResult {
  title: string;
  url: string;
  snippet: string;
  domain: string;
  score: number;
  content?: string;
  provider?: string;
}

export interface AnswerPayload {
  category: QuestionCategory;
  statusMessage: string;
  answer: string;
  spokenText?: string;
  sources?: ResearchSource[];
  answerStatus?: AnswerSourceStatus;
  uncertain?: boolean;
  requiresInternet?: boolean;
  topic?: string;
  detailLevel?: 'simple' | 'detailed' | 'example' | 'steps';
}

export interface ConversationTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  category?: QuestionCategory;
  sources?: ResearchSource[];
  answerStatus?: AnswerSourceStatus;
  timestamp: string;
}

export interface CompoundCommandPlan {
  type: 'SINGLE' | 'COMPOUND';
  rawText: string;
  steps: ParsedCommand[];
}

export interface CommandExecutionResult {
  id: string;
  success: boolean;
  intent: IntentName | QuestionCategory;
  message: string;
  spokenResponse?: string;
  data?: unknown;
  error?: string;
  requiresConfirmation?: boolean;
  confirmationToken?: string;
  durationMs: number;
  timestamp: string;
}

export interface SystemMetrics {
  cpuUsagePercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  memoryUsagePercent: number;
  batteryPercent: number | null;
  isCharging: boolean | null;
  volumePercent: number;
  isMuted: boolean;
  wifiConnected: boolean;
  wifiSsid: string | null;
  bluetoothEnabled: boolean | null;
  osVersion: string;
  hostname: string;
}

export interface AppRegistryEntry {
  id: string;
  name: string;
  aliases: string[];
  executable: string;
  path?: string;
  category: string;
  isAllowed: boolean;
}

export interface WorkflowStep {
  id: string;
  orderIndex: number;
  title: string;
  intent: IntentName;
  entities: Record<string, string>;
  timeoutMs: number;
  continueOnError: boolean;
  requiresConfirmation: boolean;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  isStarter: boolean;
  steps: WorkflowStep[];
  createdAt: string;
  updatedAt: string;
  lastRunAt?: string | null;
  lastRunStatus?: 'idle' | 'running' | 'success' | 'failed' | 'cancelled';
}

export interface ActivityLogEntry {
  id: string;
  rawCommand: string;
  detectedLanguage: string;
  intent: string;
  category: string;
  status: 'success' | 'failed' | 'cancelled' | 'pending_confirmation';
  message: string;
  errorDetails?: string | null;
  durationMs: number;
  source: 'text' | 'voice' | 'workflow' | 'shortcut';
  createdAt: string;
}

export interface PermissionRule {
  id: string;
  intent: IntentName;
  category: IntentCategory;
  description: string;
  riskLevel: RiskLevel;
  policy: PermissionPolicy;
  updatedAt: string;
}

export interface DiscoveredAppEntry {
  id: string;
  name: string;
  displayName: string;
  executablePath: string;
  launchMethod: string;
  arguments?: string | null;
  publisher?: string | null;
  source: string;
  aliases: string[];
  isInstalled: boolean;
  isAllowed: boolean;
  lastDiscoveredAt: string;
}

export interface DiscoverySummary {
  totalCount: number;
  lastRefreshedAt?: string | null;
  bySource: Record<string, number>;
  apps: DiscoveredAppEntry[];
}

export type WakeWordStateMode = 'standby' | 'listening' | 'speaking' | 'muted' | 'error';

export interface MicrophoneDeviceInfo {
  name: string;
  isDefault: boolean;
  supportedSampleRates: string;
  supportedChannels: string;
  supportedFormats: string;
  status: string;
}

export interface AudioTelemetry {
  mode: WakeWordStateMode;
  inputLevel: number;
  rmsLevel: number;
  peakLevel: number;
  noiseFloor: number;
  callbackCount: number;
  framesReceived: number;
  lastCallbackMs: number;
  sherpaChunksFed: number;
  sherpaInitialized: boolean;
  decoderInvocations: number;
  lastInferenceMs: number;
  lastRecognitionResult?: string | null;
  keywordsFilePath?: string | null;
  modelConfigSummary?: string | null;
  lastDetectionKeyword?: string | null;
  lastDetectionMs: number;
  sampleRate: number;
  channels: number;
  sampleFormat: string;
  activeDevice?: string | null;
  lastError?: string | null;
}

export interface WakeWordStatus {
  mode: WakeWordStateMode;
  enabled: boolean;
  muted: boolean;
  modelAvailable: boolean;
  engineName: string;
  modelPath?: string | null;
  activeDevice?: string | null;
  sensitivity: number;
  sessionTimeoutSec: number;
  inputLevel: number;
  rmsLevel: number;
  peakLevel: number;
  noiseFloor: number;
  callbackCount: number;
  framesReceived: number;
  lastCallbackMs: number;
  sherpaChunksFed: number;
  sherpaInitialized: boolean;
  decoderInvocations: number;
  lastInferenceMs: number;
  lastRecognitionResult?: string | null;
  keywordsFilePath?: string | null;
  modelConfigSummary?: string | null;
  lastDetectionKeyword?: string | null;
  lastDetectionMs: number;
  sampleRate: number;
  channels: number;
  sampleFormat: string;
  lastError?: string | null;
  cpuUsagePercent: number;
  memoryMb: number;
}

export interface VoiceDiagnosticCheck {
  id: string;
  name: string;
  status: 'passed' | 'warning' | 'failed';
  detail: string;
  fix?: string | null;
}

export interface VoiceDiagnosticsReport {
  overall: 'passed' | 'warning' | 'failed';
  checks: VoiceDiagnosticCheck[];
  timestamp: string;
}

export interface AppSettings {
  language: SupportedLanguage;
  voiceEnabled: boolean;
  continuousVoiceMode: boolean;
  ttsEnabled: boolean;
  ttsRate: number;
  ttsVoice: string;
  microphoneDevice: string;
  pushToTalkKey: string;
  wakeWordEnabled: boolean;
  wakeWordSensitivity: number;
  voiceSessionTimeoutSec: number;
  micMuteShortcut: string;
  runInBackground: boolean;
  startInFloatingMode: boolean;
  whisperModel: string;
  launchOnStartup: boolean;
  theme: 'dark' | 'midnight';
  notificationsEnabled: boolean;
  telemetryEnabled: boolean;
  defaultSearchEngine: 'duckduckgo' | 'google' | 'bing';
}

export interface CommandCatalogItem {
  intent: IntentName;
  category: IntentCategory;
  title: string;
  description: string;
  englishExamples: string[];
  teluguExamples: string[];
  riskLevel: RiskLevel;
  implemented: boolean;
  notes?: string;
}
