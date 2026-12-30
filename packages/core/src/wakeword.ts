export type WakeWordVoiceAction =
  | { type: 'WAKE_ONLY' }
  | { type: 'GOODBYE' }
  | { type: 'STOP_LISTENING' }
  | { type: 'CANCEL' }
  | { type: 'COMMAND'; commandText: string };

const WAKE_PREFIX_RE = /^(?:hey[\s,]+)?(?:luni|looni|luny|looney|luna)\b[\s,.:;!?-]*/i;

export function parseWakeWordTranscript(rawText: string): WakeWordVoiceAction {
  const trimmed = rawText.trim();
  const lower = trimmed.toLowerCase().replace(/[?!.]+$/g, '').trim();

  if (/^(?:goodbye|good\s+bye|bye(?:\s+bye)?)(?:[\s,]+luni)?$/.test(lower)) {
    return { type: 'GOODBYE' };
  }

  if (/^stop\s+listening$/.test(lower)) {
    return { type: 'STOP_LISTENING' };
  }

  if (/^(?:cancel|cancel\s+(?:that|it|command|action))$/.test(lower)) {
    return { type: 'CANCEL' };
  }

  const stripped = trimmed.replace(WAKE_PREFIX_RE, '').trim();
  if (!stripped) {
    return { type: 'WAKE_ONLY' };
  }

  const strippedLower = stripped.toLowerCase().replace(/[?!.]+$/g, '').trim();
  if (/^(?:goodbye|good\s+bye|bye)(?:[\s,]+luni)?$/.test(strippedLower)) {
    return { type: 'GOODBYE' };
  }
  if (/^stop\s+listening$/.test(strippedLower)) {
    return { type: 'STOP_LISTENING' };
  }
  if (/^cancel$/.test(strippedLower)) {
    return { type: 'CANCEL' };
  }

  return { type: 'COMMAND', commandText: stripped };
}
