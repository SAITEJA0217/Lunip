import type { AnswerPayload } from '@avesya/shared';

export function handleDateTimeQuestion(
  rawText: string,
  now: Date = new Date()
): AnswerPayload {
  const lower = rawText.trim().toLowerCase();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time';

  const formatDate = (d: Date) =>
    d.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

  // Date difference: "days between YYYY-MM-DD and YYYY-MM-DD"
  const diffMatch = lower.match(
    /(\d{4}-\d{2}-\d{2})\s+(?:and|to)\s+(\d{4}-\d{2}-\d{2})/
  );
  if (diffMatch) {
    const d1 = new Date(diffMatch[1]);
    const d2 = new Date(diffMatch[2]);
    if (!Number.isNaN(d1.getTime()) && !Number.isNaN(d2.getTime())) {
      const days = Math.round(
        Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)
      );
      const ans = `There are ${days} day(s) between ${diffMatch[1]} and ${diffMatch[2]}.`;
      return {
        category: 'DATE_TIME',
        statusMessage: 'Checking calendar dates...',
        answer: ans,
        spokenText: ans,
      };
    }
  }

  if (/\bdays?\s+(?:are\s+)?left\b|\bremaining\s+days?\b/.test(lower)) {
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const remaining = lastDay - now.getDate();
    const monthName = now.toLocaleDateString('en-US', { month: 'long' });
    const ans = `There are ${remaining} day(s) remaining in ${monthName} ${now.getFullYear()}.`;
    return {
      category: 'DATE_TIME',
      statusMessage: 'Calculating days remaining...',
      answer: ans,
      spokenText: ans,
    };
  }

  if (/\btomorrow\b/.test(lower)) {
    const tom = new Date(now);
    tom.setDate(now.getDate() + 1);
    const ans = `Tomorrow is ${formatDate(tom)}.`;
    return {
      category: 'DATE_TIME',
      statusMessage: 'Checking the current date...',
      answer: ans,
      spokenText: ans,
    };
  }

  if (/\byesterday\b/.test(lower)) {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const ans = `Yesterday was ${formatDate(yest)}.`;
    return {
      category: 'DATE_TIME',
      statusMessage: 'Checking the current date...',
      answer: ans,
      spokenText: ans,
    };
  }

  if (/\btime\s*zone\b|\btimezone\b/.test(lower)) {
    const ans = `Your current time zone is ${tz}.`;
    return {
      category: 'DATE_TIME',
      statusMessage: 'Checking time zone...',
      answer: ans,
      spokenText: ans,
    };
  }

  if (/\btime\b/.test(lower)) {
    const timeStr = now.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    });
    const ans = `The current local time is ${timeStr} (${tz}).`;
    return {
      category: 'DATE_TIME',
      statusMessage: 'Checking the current time...',
      answer: ans,
      spokenText: `It is ${now.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      })}.`,
    };
  }

  if (/\b(?:what\s+month|current\s+month)\b/.test(lower)) {
    const ans = `The current month is ${now.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    })}.`;
    return {
      category: 'DATE_TIME',
      statusMessage: 'Checking the current date...',
      answer: ans,
      spokenText: ans,
    };
  }

  if (/\b(?:what\s+year|current\s+year)\b/.test(lower)) {
    const ans = `The current year is ${now.getFullYear()}.`;
    return {
      category: 'DATE_TIME',
      statusMessage: 'Checking the current date...',
      answer: ans,
      spokenText: ans,
    };
  }

  const ans = `Today is ${formatDate(now)}.`;
  return {
    category: 'DATE_TIME',
    statusMessage: 'Checking the current date...',
    answer: ans,
    spokenText: ans,
  };
}

// Safe recursive-descent arithmetic parser (no eval / Function)
function evaluateMathExpression(expr: string): number {
  let pos = 0;
  const s = expr.replace(/\s+/g, '');

  function parseExpr(): number {
    let left = parseTerm();
    while (pos < s.length && (s[pos] === '+' || s[pos] === '-')) {
      const op = s[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (pos < s.length && (s[pos] === '*' || s[pos] === '/')) {
      const op = s[pos++];
      const right = parsePower();
      if (op === '/') {
        if (right === 0) throw new Error('Division by zero is undefined.');
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (pos < s.length && s[pos] === '^') {
      pos++;
      return Math.pow(base, parsePower());
    }
    return base;
  }

  function parseUnary(): number {
    if (s[pos] === '-') {
      pos++;
      return -parsePrimary();
    }
    if (s[pos] === '+') {
      pos++;
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (s[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (s[pos] !== ')') throw new Error('Mismatched parentheses.');
      pos++;
      return val;
    }
    const start = pos;
    while (pos < s.length && /[0-9.]/.test(s[pos])) {
      pos++;
    }
    if (start === pos) throw new Error('Invalid mathematical expression.');
    const num = Number(s.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number.');
    return num;
  }

  const result = parseExpr();
  if (pos !== s.length) throw new Error('Unexpected characters in expression.');
  return result;
}

export function handleCalculation(rawText: string): AnswerPayload | null {
  const lower = rawText.trim().toLowerCase().replace(/[?!]+$/, '');

  // Percentage: "what is 15% of 200" or "20 percent of 450"
  const pctMatch = lower.match(
    /(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/
  );
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const base = Number(pctMatch[2]);
    const val = Number(((pct / 100) * base).toFixed(6));
    const ans = `${pct}% of ${base} is ${val}.`;
    return {
      category: 'CALCULATION',
      statusMessage: 'Calculating...',
      answer: ans,
      spokenText: ans,
    };
  }

  // Unit conversions
  const convMatch = lower.match(
    /(\d+(?:\.\d+)?)\s*(km|kilometers?|miles?|mi|kg|kilograms?|lbs?|pounds?|c|celsius|f|fahrenheit|cm|inches?|in|gb|mb)\s+(?:to|in)\s+(km|kilometers?|miles?|mi|kg|kilograms?|lbs?|pounds?|c|celsius|f|fahrenheit|cm|inches?|in|gb|mb)/
  );
  if (convMatch) {
    const v = Number(convMatch[1]);
    const from = convMatch[2];
    const to = convMatch[3];
    let res: number | null = null;
    if (from.startsWith('km') && (to.startsWith('mi') || to === 'mi')) res = v * 0.621371;
    else if (from.startsWith('mi') && to.startsWith('km')) res = v * 1.60934;
    else if (from.startsWith('kg') && (to.startsWith('lb') || to.startsWith('pound'))) res = v * 2.20462;
    else if ((from.startsWith('lb') || from.startsWith('pound')) && to.startsWith('kg')) res = v * 0.453592;
    else if ((from === 'c' || from === 'celsius') && (to === 'f' || to === 'fahrenheit')) res = (v * 9) / 5 + 32;
    else if ((from === 'f' || from === 'fahrenheit') && (to === 'c' || to === 'celsius')) res = ((v - 32) * 5) / 9;
    else if (from === 'cm' && (to.startsWith('inch') || to === 'in')) res = v / 2.54;
    else if ((from.startsWith('inch') || from === 'in') && to === 'cm') res = v * 2.54;
    else if (from === 'gb' && to === 'mb') res = v * 1024;
    else if (from === 'mb' && to === 'gb') res = v / 1024;

    if (res !== null) {
      const rounded = Number(res.toFixed(4));
      const ans = `${v} ${from} = ${rounded} ${to}.`;
      return {
        category: 'CALCULATION',
        statusMessage: 'Converting units...',
        answer: ans,
        spokenText: ans,
      };
    }
  }

  // Basic linear equation: "solve 2x + 6 = 14"
  const eqMatch = lower.match(/solve\s+(-?\d+(?:\.\d+)?)?x\s*([+-]\s*\d+(?:\.\d+)?)?\s*=\s*(-?\d+(?:\.\d+)?)/);
  if (eqMatch) {
    const a = eqMatch[1] ? Number(eqMatch[1]) : 1;
    const b = eqMatch[2] ? Number(eqMatch[2].replace(/\s+/g, '')) : 0;
    const c = Number(eqMatch[3]);
    if (a !== 0) {
      const x = Number(((c - b) / a).toFixed(4));
      const ans = `x = ${x}.`;
      return {
        category: 'CALCULATION',
        statusMessage: 'Solving equation...',
        answer: ans,
        spokenText: `x equals ${x}.`,
      };
    }
  }

  // Natural-language arithmetic
  const normalizedExpr = lower
    .replace(/^(?:what\s+is|calculate|compute|evaluate)\s+/i, '')
    .replace(/\bmultiplied\s+by\b|\btimes\b/g, '*')
    .replace(/\bdivided\s+by\b|\bover\b/g, '/')
    .replace(/\bplus\b|\badded\s+to\b/g, '+')
    .replace(/\bminus\b|\bsubtracted\s+from\b/g, '-')
    .replace(/\bto\s+the\s+power\s+of\b/g, '^');

  if (/^[0-9+\-*/^().\s]+$/.test(normalizedExpr) && /\d/.test(normalizedExpr)) {
    try {
      const value = evaluateMathExpression(normalizedExpr);
      const rounded = Number(value.toFixed(6));
      const ans = `${normalizedExpr.trim()} = ${rounded}`;
      return {
        category: 'CALCULATION',
        statusMessage: 'Calculating...',
        answer: ans,
        spokenText: `The answer is ${rounded}.`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid calculation.';
      return {
        category: 'CALCULATION',
        statusMessage: 'Calculation error',
        answer: msg,
        spokenText: msg,
      };
    }
  }

  return null;
}

const EN_TO_TE_PHRASES: Record<string, { telugu: string; tenglish: string }> = {
  hello: { telugu: 'నమస్కారం', tenglish: 'Namaskaram' },
  'good morning': { telugu: 'శుభోదయం', tenglish: 'Shubhodayam' },
  'thank you': { telugu: 'ధన్యవాదాలు', tenglish: 'Dhanyavaadaalu' },
  'how are you': { telugu: 'మీరు ఎలా ఉన్నారు?', tenglish: 'Meeru ela unnaru?' },
  'open': { telugu: 'తెరువు', tenglish: 'Teruvu / Open cheyyi' },
  'water': { telugu: 'నీళ్ళు', tenglish: 'Neellu' },
  'computer': { telugu: 'కంప్యూటర్', tenglish: 'Computer' },
  'i am fine': { telugu: 'నేను బాగున్నాను', tenglish: 'Nenu baagunnanu' },
};

export function handleTranslation(rawText: string): AnswerPayload {
  const cleaned = rawText
    .trim()
    .replace(/^translate\s+(?:this\s+sentence\s+|this\s+)?(?:into|to)\s+telugu[:\s-]*/i, '')
    .replace(/\s+(?:into|to)\s+telugu[?.!]*$/i, '')
    .replace(/^translate\s+/i, '')
    .replace(/["']/g, '')
    .trim()
    .toLowerCase();

  const hit = EN_TO_TE_PHRASES[cleaned];
  if (hit) {
    const ans = `"${cleaned}" in Telugu: ${hit.telugu} (${hit.tenglish}).`;
    return {
      category: 'TRANSLATION',
      statusMessage: 'Translating offline...',
      answer: ans,
      spokenText: hit.tenglish,
    };
  }

  return {
    category: 'TRANSLATION',
    statusMessage: 'Offline translation limit',
    answer: `Offline phrase translation currently supports common expressions (e.g. "Hello", "Good morning", "Thank you", "How are you"). Full arbitrary sentence translation requires an optional local LLM or online translation provider.`,
    uncertain: true,
  };
}

export function handleSummarization(rawText: string): AnswerPayload {
  const body = rawText
    .replace(
      /^(?:(?:give\s+(?:me\s+)?(?:a\s+)?(?:short\s+)?)?(?:summarize|summarise|summary\s+of|tl;dr)\s*(?:this\s+text|the\s+following)?[:\s-]*)/i,
      ''
    )
    .trim();
  const sentences = body
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);

  if (sentences.length <= 1) {
    return {
      category: 'TEXT_SUMMARIZATION',
      statusMessage: 'Summarization notice',
      answer:
        body.length > 0
          ? `Summary: ${body}`
          : 'Please provide a multi-sentence paragraph after "Summarize:" to condense it.',
    };
  }

  // Extractive summary: pick first, middle/informative, and concluding key sentences
  const picked =
    sentences.length <= 3
      ? sentences.slice(0, 2)
      : [sentences[0], sentences[Math.floor(sentences.length / 2)], sentences[sentences.length - 1]];
  const summary = picked.join(' ');
  return {
    category: 'TEXT_SUMMARIZATION',
    statusMessage: 'Summarizing text...',
    answer: `Summary: ${summary}`,
    spokenText: summary,
  };
}
