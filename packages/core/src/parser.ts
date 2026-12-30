import type {
  CompoundCommandPlan,
  IntentCategory,
  IntentName,
  ParsedCommand,
  RiskLevel,
} from '@avesya/shared';
import {
  APP_ALIASES,
  KNOWN_FOLDERS,
  WEBSITE_SHORTCUTS,
} from './dictionary';
import { detectLanguage, normalizeText } from './normalizer';

interface IntentRule {
  intent: IntentName;
  category: IntentCategory;
  riskLevel: RiskLevel;
  patterns: RegExp[];
  extract: (match: RegExpMatchArray, normalized: string) => Record<string, string>;
}

const RULES: IntentRule[] = [
  // Lock computer
  {
    intent: 'LOCK_COMPUTER',
    category: 'system',
    riskLevel: 'moderate',
    patterns: [
      /^lock\s+(?:my\s+)?(?:computer|pc|screen|workstation)$/,
      /^(?:computer|pc|screen)\s+lock\s+cheyyi$/,
      /^కంప్యూటర్\s+లాక్\s+చేయి$/,
    ],
    extract: () => ({}),
  },
  // Screenshot
  {
    intent: 'TAKE_SCREENSHOT',
    category: 'system',
    riskLevel: 'safe',
    patterns: [
      /^(?:take\s+(?:a\s+)?screenshot|capture\s+screen|screenshot)$/,
      /^screenshot\s+teeyi$/,
      /^స్క్రీన్‌షాట్\s+తీయి$/,
    ],
    extract: () => ({}),
  },
  // Volume Up / Down / Set / Mute / Unmute
  {
    intent: 'VOLUME_UP',
    category: 'system',
    riskLevel: 'safe',
    patterns: [
      /^(?:increase|raise|turn\s+up)\s+(?:the\s+)?volume$/,
      /^volume\s+(?:up|penchu)$/,
      /^వాల్యూమ్\s+పెంచు$/,
    ],
    extract: () => ({}),
  },
  {
    intent: 'VOLUME_DOWN',
    category: 'system',
    riskLevel: 'safe',
    patterns: [
      /^(?:decrease|lower|reduce|turn\s+down)\s+(?:the\s+)?volume$/,
      /^volume\s+(?:down|tagginchu)$/,
      /^వాల్యూమ్\s+తగ్గించు$/,
    ],
    extract: () => ({}),
  },
  {
    intent: 'VOLUME_SET',
    category: 'system',
    riskLevel: 'safe',
    patterns: [
      /^(?:set\s+)?volume\s+(?:to\s+)?(\d{1,3})\s*%?$/,
      /^volume\s+(\d{1,3})\s+pettu$/,
    ],
    extract: (m) => ({ level: String(Math.min(100, Number(m[1]))) }),
  },
  {
    intent: 'MUTE',
    category: 'system',
    riskLevel: 'safe',
    patterns: [
      /^(?:mute|mute\s+(?:my\s+)?(?:audio|volume|laptop|pc|computer|sound)|sound\s+aapu)$/,
    ],
    extract: () => ({}),
  },
  {
    intent: 'UNMUTE',
    category: 'system',
    riskLevel: 'safe',
    patterns: [
      /^(?:unmute|unmute\s+(?:my\s+)?(?:audio|volume|laptop|pc|computer|sound))$/,
    ],
    extract: () => ({}),
  },
  // Battery & System Info & Wi-Fi / Bluetooth
  {
    intent: 'BATTERY_STATUS',
    category: 'system',
    riskLevel: 'safe',
    patterns: [
      /^(?:what\s+is\s+(?:my\s+)?battery(?:\s+status|\s+level)?|(?:check\s+)?battery(?:\s+status|\s+level)?)$/,
      /^battery\s+chupinchu$/,
    ],
    extract: () => ({}),
  },
  {
    intent: 'SYSTEM_INFO',
    category: 'system',
    riskLevel: 'safe',
    patterns: [
      /^(?:system\s+info|system\s+status|cpu\s+(?:and\s+)?memory|ram\s+usage)$/,
    ],
    extract: () => ({}),
  },
  {
    intent: 'WIFI_STATUS',
    category: 'system',
    riskLevel: 'safe',
    patterns: [/^(?:check\s+)?wifi(?:\s+status)?$/, /^wi-fi\s+status$/],
    extract: () => ({}),
  },
  {
    intent: 'BLUETOOTH_STATUS',
    category: 'system',
    riskLevel: 'safe',
    patterns: [/^(?:check\s+)?bluetooth(?:\s+status)?$/],
    extract: () => ({}),
  },
  // Window management
  {
    intent: 'CLOSE_APPLICATION',
    category: 'applications',
    riskLevel: 'moderate',
    patterns: [
      /^close\s+(?:current\s+|active\s+)?window$/,
      /^close\s+this\s+app$/,
      /^window\s+close\s+cheyyi$/,
    ],
    extract: () => ({}),
  },
  {
    intent: 'WINDOW_MINIMIZE',
    category: 'system',
    riskLevel: 'safe',
    patterns: [/^minimize\s+(?:current\s+|active\s+)?window$/],
    extract: () => ({}),
  },
  {
    intent: 'WINDOW_MAXIMIZE',
    category: 'system',
    riskLevel: 'safe',
    patterns: [/^maximize\s+(?:current\s+|active\s+)?window$/],
    extract: () => ({}),
  },
  {
    intent: 'SWITCH_WINDOW',
    category: 'applications',
    riskLevel: 'safe',
    patterns: [
      /^switch\s+(?:to\s+)?(.+?)(?:\s+window)?$/,
      /^focus\s+(.+)$/,
    ],
    extract: (m) => ({ application: m[1].trim() }),
  },
  // Application discovery commands
  {
    intent: 'REFRESH_APPS',
    category: 'applications',
    riskLevel: 'safe',
    patterns: [
      /^(?:refresh|rescan|update)\s+(?:installed\s+)?(?:applications|apps|application\s+catalogue)$/,
    ],
    extract: () => ({}),
  },
  {
    intent: 'LIST_APPS',
    category: 'applications',
    riskLevel: 'safe',
    patterns: [
      /^(?:list|show)\s+(?:all\s+)?(?:installed\s+)?(?:applications|apps)$/,
    ],
    extract: () => ({}),
  },
  {
    intent: 'FIND_APP',
    category: 'applications',
    riskLevel: 'safe',
    patterns: [
      /^(?:find\s+installed\s+application|is\s+application\s+installed)\s+(.+)$/,
      /^is\s+(.+?)\s+installed$/,
    ],
    extract: (m) => ({ application: m[1].trim() }),
  },
  // File operations
  {
    intent: 'CREATE_FOLDER',
    category: 'files',
    riskLevel: 'safe',
    patterns: [
      /^create\s+(?:a\s+)?(?:new\s+)?folder\s+(?:called\s+|named\s+)?(.+?)\s+(?:on|in)\s+(desktop|documents|downloads)$/,
      /^create\s+(?:a\s+)?(?:new\s+)?folder\s+(?:called\s+|named\s+)?(.+)$/,
      /^make\s+(?:a\s+)?folder\s+(.+)$/,
      /^(?:kotha\s+)?folder\s+(.+?)\s+create\s+cheyyi$/,
      /^(.+?)\s+folder\s+create\s+cheyyi$/,
      /^కొత్త\s+ఫోల్డర్\s+(.+?)\s+సృష్టించు$/,
    ],
    extract: (m) => {
      if (m[2]) {
        const base = KNOWN_FOLDERS[m[2].trim().toLowerCase()] || m[2].trim();
        return { folder: `${base}\\${m[1].trim()}` };
      }
      return { folder: m[1].trim() };
    },
  },
  {
    intent: 'FIND_RECENT_FILES',
    category: 'files',
    riskLevel: 'safe',
    patterns: [
      /^(?:find|show|list)\s+(?:my\s+)?recent\s+files$/,
      /^recent\s+files$/,
    ],
    extract: () => ({}),
  },
  {
    intent: 'SEARCH_BY_EXTENSION',
    category: 'files',
    riskLevel: 'safe',
    patterns: [
      /^(?:search|find)\s+(?:for\s+)?\.?([a-z0-9]{2,6})\s+files$/,
    ],
    extract: (m) => ({ extension: m[1].trim() }),
  },
  {
    intent: 'SEARCH_FILES',
    category: 'files',
    riskLevel: 'safe',
    patterns: [
      /^(?:find|search)\s+my\s+(.+)$/,
      /^search\s+files?\s+(?:for\s+)?(.+)$/,
      /^(.+?)\s+file\s+vethuku$/,
    ],
    extract: (m) => ({ query: m[1].trim() }),
  },
  {
    intent: 'WRITE_NOTE',
    category: 'productivity',
    riskLevel: 'safe',
    patterns: [
      /^(?:write|create|save)\s+(?:a\s+)?note\s+(?:about\s+)?(.+)$/,
      /^type\s+(.+)$/,
    ],
    extract: (m) => ({ text: m[1].trim() }),
  },
  {
    intent: 'RENAME_FILE',
    category: 'files',
    riskLevel: 'moderate',
    patterns: [/^rename\s+(.+?)\s+to\s+(.+)$/],
    extract: (m) => ({ source: m[1].trim(), target: m[2].trim() }),
  },
  {
    intent: 'MOVE_FILE',
    category: 'files',
    riskLevel: 'moderate',
    patterns: [/^move\s+(.+?)\s+to\s+(.+)$/],
    extract: (m) => ({ source: m[1].trim(), destination: m[2].trim() }),
  },
  {
    intent: 'COPY_FILE',
    category: 'files',
    riskLevel: 'safe',
    patterns: [/^copy\s+(.+?)\s+to\s+(.+)$/],
    extract: (m) => ({ source: m[1].trim(), destination: m[2].trim() }),
  },
  {
    intent: 'DELETE_FILE',
    category: 'files',
    riskLevel: 'sensitive',
    patterns: [/^delete\s+(?:file\s+|folder\s+)?(.+)$/],
    extract: (m) => ({ target: m[1].trim() }),
  },
  // Web Search
  {
    intent: 'WEB_SEARCH',
    category: 'browser',
    riskLevel: 'safe',
    patterns: [
      /^(?:search\s+(?:the\s+)?web\s+for|google|search\s+for|search(?!\s+for$)|find)\s+(.+)$/,
      /^(.+?)\s+google\s+cheyyi$/,
    ],
    extract: (m) => ({ query: m[1].trim() }),
  },
  // Playwright Browser Workflow
  {
    intent: 'BROWSER_WORKFLOW',
    category: 'browser',
    riskLevel: 'moderate',
    patterns: [
      /^(?:run\s+browser\s+workflow|automate\s+browser)\s+(https?:\/\/\S+|[a-z0-9.-]+\.[a-z]{2,})$/,
      /^open\s+(https?:\/\/\S+|[a-z0-9.-]+\.[a-z]{2,})\s+in\s+playwright$/,
    ],
    extract: (m) => {
      const rawUrl = m[1].trim();
      const url = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
      return {
        url,
        steps: JSON.stringify([{ action: 'goto', url }]),
      };
    },
  },
  // Open Folder / Website / Application (unified "open ..." / "... open cheyyi")
  {
    intent: 'OPEN_FOLDER',
    category: 'files',
    riskLevel: 'safe',
    patterns: [
      /^open\s+(.+?)\s+folder$/,
      /^(.+?)\s+folder\s+open\s+cheyyi$/,
      /^(downloads|documents|desktop|pictures|music|videos)\s+open\s+cheyyi$/,
      /^open\s+(downloads|documents|desktop|pictures|music|videos)$/,
    ],
    extract: (m) => {
      const raw = m[1].trim().toLowerCase();
      return { folder: KNOWN_FOLDERS[raw] || m[1].trim() };
    },
  },
  {
    intent: 'OPEN_WEBSITE',
    category: 'browser',
    riskLevel: 'safe',
    patterns: [
      /^(?:open|go\s+to|navigate\s+to)\s+(https?:\/\/\S+|(?:youtube|github|google|duckduckgo|wikipedia|gmail)|[a-z0-9.-]+\.[a-z]{2,})$/,
      /^(youtube|github|google|duckduckgo|wikipedia|gmail|https?:\/\/\S+|[a-z0-9.-]+\.[a-z]{2,})\s+open\s+cheyyi$/,
    ],
    extract: (m) => {
      const raw = m[1].trim().toLowerCase();
      const mapped = WEBSITE_SHORTCUTS[raw] || m[1].trim();
      return { url: /^https?:\/\//i.test(mapped) ? mapped : `https://${mapped}` };
    },
  },
  {
    intent: 'OPEN_APPLICATION',
    category: 'applications',
    riskLevel: 'safe',
    patterns: [
      /^(?:open|launch|start)\s+(.+)$/,
      /^(.+?)\s+open\s+cheyyi$/,
      /^(.+?)\s+తెరువు$/,
    ],
    extract: (m) => {
      const raw = m[1].trim().toLowerCase();
      return { application: APP_ALIASES[raw] || raw };
    },
  },
  // Help
  {
    intent: 'HELP',
    category: 'productivity',
    riskLevel: 'safe',
    patterns: [/^(?:help|commands|what can you do)$/],
    extract: () => ({}),
  },
];

export function parseCommand(rawText: string): ParsedCommand {
  const normalizedText = normalizeText(rawText);
  const detectedLanguage = detectLanguage(rawText);

  if (!normalizedText) {
    return {
      rawText,
      normalizedText,
      detectedLanguage,
      intent: 'UNKNOWN',
      category: 'system',
      entities: {},
      confidence: 0,
      requiresConfirmation: false,
      riskLevel: 'safe',
    };
  }

  for (const rule of RULES) {
    for (const pattern of rule.patterns) {
      const match = normalizedText.match(pattern);
      if (match) {
        const entities = rule.extract(match, normalizedText);
        return {
          rawText,
          normalizedText,
          detectedLanguage,
          intent: rule.intent,
          category: rule.category,
          entities,
          confidence: 0.95,
          matchedPattern: pattern.source,
          requiresConfirmation: rule.riskLevel === 'sensitive',
          riskLevel: rule.riskLevel,
        };
      }
    }
  }

  return {
    rawText,
    normalizedText,
    detectedLanguage,
    intent: 'UNKNOWN',
    category: 'system',
    entities: {},
    confidence: 0,
    requiresConfirmation: false,
    riskLevel: 'safe',
  };
}

const ACTION_STARTER_RE =
  /^(?:open|launch|start|close|switch|focus|create|make|find|search|google|go\s+to|navigate\s+to|write|type|take|capture|screenshot|increase|raise|decrease|lower|reduce|set|volume|mute|unmute|lock|check|what\s+is|run)\b/i;

function splitCompoundClauses(rawText: string): string[] {
  const normalized = normalizeText(rawText);
  if (!normalized) return [];

  // Split only at conjunctions followed by a recognized action verb
  const parts = normalized.split(
    /\s+(?:and\s+then|after\s+that|followed\s+by|and|then)\s+(?=(?:open|launch|start|close|switch|focus|create|make|find|search|google|go\s+to|navigate\s+to|write|type|take|capture|screenshot|increase|raise|decrease|lower|reduce|set|volume|mute|unmute|lock|check|what\s+is|run)\b)/i
  );

  const cleaned = parts.map((p) => p.trim()).filter(Boolean);
  if (cleaned.length <= 1) {
    return [rawText];
  }
  return cleaned.filter((c) => ACTION_STARTER_RE.test(c) || cleaned.length === 1);
}

export function parseCommandPlan(rawText: string): CompoundCommandPlan {
  const clauses = splitCompoundClauses(rawText);
  if (clauses.length <= 1) {
    return {
      type: 'SINGLE',
      rawText,
      steps: [parseCommand(rawText)],
    };
  }

  const steps = clauses.map((clause) => parseCommand(clause));

  // Propagate browser/site/folder context across sequential steps
  let activeBrowser: string | undefined;
  let activeSite: string | undefined;
  let lastCreatedFolder: string | undefined;
  for (const step of steps) {
    if (
      step.intent === 'OPEN_APPLICATION' &&
      (step.entities.application === 'chrome' || step.entities.application === 'edge')
    ) {
      activeBrowser = step.entities.application;
    } else if (step.intent === 'CREATE_FOLDER' && step.entities.folder) {
      lastCreatedFolder = step.entities.folder;
    } else if (
      step.intent === 'OPEN_APPLICATION' &&
      step.entities.application === 'it' &&
      lastCreatedFolder
    ) {
      step.intent = 'OPEN_FOLDER';
      step.category = 'files';
      step.entities = { folder: lastCreatedFolder };
    } else if (
      step.intent === 'OPEN_WEBSITE' &&
      step.entities.url?.includes('youtube.com')
    ) {
      activeSite = 'youtube';
    } else if (step.intent === 'WEB_SEARCH' || step.intent === 'OPEN_WEBSITE') {
      if (activeBrowser && !step.entities.browser) {
        step.entities.browser = activeBrowser;
      }
      if (step.intent === 'WEB_SEARCH' && activeSite && !step.entities.site) {
        step.entities.site = activeSite;
      }
    }
  }

  return {
    type: 'COMPOUND',
    rawText,
    steps,
  };
}
