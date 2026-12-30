import { SPEECH_CORRECTIONS, TENGLISH_MARKERS } from './dictionary';

export function normalizeText(raw: string): string {
  let text = raw
    .trim()
    .replace(/[?!.,;:"'`]+$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();

  for (const [mistake, correction] of Object.entries(SPEECH_CORRECTIONS)) {
    const regex = new RegExp(`\\b${mistake.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    text = text.replace(regex, correction);
  }

  return text.trim();
}

export function detectLanguage(text: string): 'en' | 'te' | 'te-en' {
  // Unicode range for Telugu script: U+0C00 to U+0C7F
  const hasTeluguScript = /[\u0C00-\u0C7F]/.test(text);
  if (hasTeluguScript) {
    return 'te';
  }
  const lower = text.toLowerCase();
  const hasTenglish = TENGLISH_MARKERS.some((marker) =>
    new RegExp(`\\b${marker}\\b`, 'i').test(lower)
  );
  if (hasTenglish) {
    return 'te-en';
  }
  return 'en';
}
