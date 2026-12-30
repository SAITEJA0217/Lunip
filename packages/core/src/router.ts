import type {
  AnswerPayload,
  CompoundCommandPlan,
  QuestionCategory,
} from '@avesya/shared';
import { ConversationContextManager } from './context';
import {
  handleCalculation,
  handleDateTimeQuestion,
  handleSummarization,
  handleTranslation,
} from './intelligence';
import { lookupLocalKnowledge } from './knowledge';
import { parseCommandPlan } from './parser';

export type RouteDecision =
  | {
      kind: 'ANSWER';
      category: QuestionCategory;
      payload: AnswerPayload;
    }
  | {
      kind: 'NEEDS_RESEARCH';
      category: 'GENERAL_KNOWLEDGE' | 'EXPLANATION' | 'WEATHER' | 'FOLLOW_UP_QUESTION';
      query: string;
      statusMessage: string;
      city?: string;
    }
  | {
      kind: 'COMMAND';
      category: QuestionCategory;
      plan: CompoundCommandPlan;
      statusMessage: string;
    };

export function routeUserInput(
  rawText: string,
  context?: ConversationContextManager
): RouteDecision {
  const trimmed = rawText.trim();
  const lower = trimmed.toLowerCase().replace(/[?!.]+$/g, '').trim();

  // 1. GREETING
  if (
    /^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|namaskaram|namaste)(?:\s+lunip)?$/.test(
      lower
    )
  ) {
    return {
      kind: 'ANSWER',
      category: 'GREETING',
      payload: {
        category: 'GREETING',
        statusMessage: 'Ready',
        answer: "Hello! I'm LUNIP, your intelligent desktop agent. How can I help?",
        spokenText: "Hello! I'm LUNIP. How can I help?",
      },
    };
  }

  // 2. FOLLOW_UP_QUESTION (using conversational context)
  if (
    context?.lastTopic &&
    /^(?:give\s+(?:me\s+)?(?:an?\s+)?examples?|examples?\s+please|explain\s+(?:it\s+|that\s+)?in\s+simple\s+words|simplify\s+that|explain\s+more|tell\s+me\s+more|step\s+by\s+step|(?:tell\s+me\s+|what\s+are\s+)?the\s+steps|which\s+one\s+is\s+best|why|how\s+does\s+it\s+work)$/.test(
      lower
    )
  ) {
    const detailLevel = /example/.test(lower)
      ? 'example'
      : /simple|simplify/.test(lower)
      ? 'simple'
      : /step/.test(lower)
      ? 'steps'
      : 'detailed';
    if (!/which\s+one\s+is\s+best/i.test(lower)) {
      const local = lookupLocalKnowledge(trimmed, detailLevel, context.lastTopic);
      if (local) {
        return {
          kind: 'ANSWER',
          category: 'FOLLOW_UP_QUESTION',
          payload: { ...local, category: 'FOLLOW_UP_QUESTION', answerStatus: 'local' },
        };
      }
    }
    return {
      kind: 'NEEDS_RESEARCH',
      category: 'FOLLOW_UP_QUESTION',
      query: `${context.lastTopic} ${lower}`,
      statusMessage: 'Searching the internet...',
    };
  }

  // 3. DATE_TIME
  if (
    /\b(?:what\s+time|current\s+time|time\s+is\s+it|today'?s\s+date|what\s+date|what\s+day|which\s+day|tomorrow|yesterday|days?\s+(?:are\s+)?left|remaining\s+days?|time\s*zone|timezone|what\s+month|what\s+year|days?\s+between)\b/.test(
      lower
    )
  ) {
    return {
      kind: 'ANSWER',
      category: 'DATE_TIME',
      payload: handleDateTimeQuestion(trimmed),
    };
  }

  // 4. CALCULATION
  const calc = handleCalculation(trimmed);
  if (calc) {
    return {
      kind: 'ANSWER',
      category: 'CALCULATION',
      payload: calc,
    };
  }

  // 5. WEATHER
  if (/\b(?:weather|temperature|forecast|is\s+it\s+raining)\b/.test(lower)) {
    const cityMatch = trimmed.match(/\b(?:in|for|at)\s+([a-zA-Z\s]+?)[?.!]*$/i);
    const city = cityMatch ? cityMatch[1].trim() : undefined;
    if (!city) {
      return {
        kind: 'ANSWER',
        category: 'WEATHER',
        payload: {
          category: 'WEATHER',
          statusMessage: 'City required',
          answer:
            'Which city would you like the weather for? For example: "Weather in Hyderabad".',
          spokenText: 'Which city would you like the weather for?',
        },
      };
    }
    return {
      kind: 'NEEDS_RESEARCH',
      category: 'WEATHER',
      query: city,
      city,
      statusMessage: `Checking weather for ${city}...`,
    };
  }

  // 6. TRANSLATION
  if (/\btranslate\b/.test(lower)) {
    return {
      kind: 'ANSWER',
      category: 'TRANSLATION',
      payload: handleTranslation(trimmed),
    };
  }

  // 7. TEXT_SUMMARIZATION
  if (
    /^(?:summarize|summarise|tl;dr|(?:give\s+(?:me\s+)?(?:a\s+)?(?:short\s+)?)?summary\s+of)\b/.test(
      lower
    )
  ) {
    return {
      kind: 'ANSWER',
      category: 'TEXT_SUMMARIZATION',
      payload: { ...handleSummarization(trimmed), answerStatus: 'local' },
    };
  }

  // 8. REMINDER
  const remMatch = trimmed.match(/^(?:remind\s+me\s+(?:to\s+)?|set\s+(?:a\s+)?reminder\s+(?:to\s+)?)(.+)$/i);
  if (remMatch) {
    const note = remMatch[1].trim();
    return {
      kind: 'ANSWER',
      category: 'REMINDER',
      payload: {
        category: 'REMINDER',
        statusMessage: 'Saving reminder...',
        answer: `Reminder noted: "${note}".`,
        spokenText: `Reminder saved: ${note}.`,
        topic: note,
      },
    };
  }

  // 9. Check Desktop Command / Compound Plan (only if it's an actionable command, NOT a general question!)
  const isExplicitCommand = /^(?:open|launch|close|start|search\s+for|google|create|delete|move|copy|rename|take\s+a\s+screenshot|lock|mute|unmute|increase|decrease|set\s+volume)\b/i.test(
    lower
  );
  const isQuestionPrefix =
    !isExplicitCommand &&
    (/^(?:what\s+is|what's|who\s+is|who\s+was|who\s+won|where\s+is|when\s+was|why\s+does|why\s+is|how\s+does|how\s+do|how\s+to|how\s+many|explain|define|describe|tell\s+me\s+about|what\s+are|which\s+is|compare|difference\s+between|can\s+you\s+explain)\b/i.test(
      lower
    ) ||
      /\b(?:vs|versus)\b/i.test(lower)) &&
    !/\b(?:battery|system|wifi|wi-fi|bluetooth|cpu|memory|ram)\b/i.test(lower);

  const isLiveOrRecent =
    /\b(?:latest|news|today|current|currently|recent|trending|happening|version|who\s+won|population|job\s+opportunities|trends|error)\b/i.test(
      lower
    );

  if (!isQuestionPrefix && !isLiveOrRecent) {
    const plan = parseCommandPlan(trimmed);
    const first = plan.steps[0];
    if (first && first.intent !== 'UNKNOWN') {
      const cat: QuestionCategory =
        first.intent === 'WEB_SEARCH' || first.intent === 'OPEN_WEBSITE'
          ? 'WEB_SEARCH'
          : first.category === 'files'
          ? 'FILE_OPERATION'
          : first.category === 'workflows'
          ? 'AUTOMATION'
          : first.category === 'system'
          ? 'SYSTEM_INFORMATION'
          : 'APPLICATION_COMMAND';

      return {
        kind: 'COMMAND',
        category: cat,
        plan,
        statusMessage:
          cat === 'WEB_SEARCH'
            ? 'Searching the web...'
            : 'Executing your command...',
      };
    }
  }

  // 10. EXPLANATION / GENERAL_KNOWLEDGE (skip static KB when query asks for live/recent/comparative info)
  const isExplain = /^(?:explain|define|describe|how\s+does|compare|difference\s+between|can\s+you\s+explain)\b/i.test(
    lower
  );
  if (!isLiveOrRecent && !/\b(?:compare|vs|versus)\b/i.test(lower)) {
    const detailLevel = /example/.test(lower)
      ? 'example'
      : /simple/.test(lower)
      ? 'simple'
      : /step/.test(lower)
      ? 'steps'
      : isExplain
      ? 'detailed'
      : 'simple';
    const localKnowledge = lookupLocalKnowledge(trimmed, detailLevel);
    if (localKnowledge) {
      return {
        kind: 'ANSWER',
        category: isExplain ? 'EXPLANATION' : 'GENERAL_KNOWLEDGE',
        payload: {
          ...localKnowledge,
          category: isExplain ? 'EXPLANATION' : 'GENERAL_KNOWLEDGE',
          answerStatus: 'local',
        },
      };
    }
  }

  // 11. Any remaining question or live/unknown factual query -> Web Research (never fabricated!)
  if (
    isQuestionPrefix ||
    isLiveOrRecent ||
    trimmed.endsWith('?')
  ) {
    return {
      kind: 'NEEDS_RESEARCH',
      category: isExplain ? 'EXPLANATION' : 'GENERAL_KNOWLEDGE',
      query: trimmed,
      statusMessage: 'Searching the internet...',
    };
  }

  return {
    kind: 'ANSWER',
    category: 'UNKNOWN',
    payload: {
      category: 'UNKNOWN',
      statusMessage: 'Clarification needed',
      answer: `I'm not sure whether "${trimmed}" is a desktop command or a question. Try asking a question (e.g. "What is machine learning?") or giving a command (e.g. "Open Chrome").`,
      uncertain: true,
    },
  };
}
