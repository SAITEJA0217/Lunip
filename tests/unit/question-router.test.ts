import { describe, expect, it } from 'vitest';
import {
  ConversationContextManager,
  handleCalculation,
  handleDateTimeQuestion,
  routeUserInput,
} from '@avesya/core';

describe('LUNIP v0.2.0 Local Intelligence — Date & Time', () => {
  const fixedDate = new Date(2026, 11, 16, 14, 30, 0); // Dec 16, 2026 (Wednesday)

  it('answers current time and date using the provided clock', () => {
    const timeAns = handleDateTimeQuestion('What time is it?', fixedDate);
    expect(timeAns.answer).toContain(':');

    const dateAns = handleDateTimeQuestion("What is today's date?", fixedDate);
    expect(dateAns.answer).toContain('2026');
    expect(dateAns.answer).toContain('December');
  });

  it('computes tomorrow, yesterday, day of week, and days remaining in month', () => {
    const tomorrowAns = handleDateTimeQuestion('Which day is tomorrow?', fixedDate);
    expect(tomorrowAns.answer).toContain('Thursday');
    expect(tomorrowAns.answer).toContain('17');

    const yesterdayAns = handleDateTimeQuestion('What day was yesterday?', fixedDate);
    expect(yesterdayAns.answer).toContain('Tuesday');
    expect(yesterdayAns.answer).toContain('15');

    const leftAns = handleDateTimeQuestion(
      'How many days are left this month?',
      fixedDate
    );
    expect(leftAns.answer).toContain('15 day(s) remaining');
  });
});

describe('LUNIP v0.2.0 Local Intelligence — Safe Calculations', () => {
  it('evaluates arithmetic, percentages, unit conversions, and linear equations', () => {
    const mult = handleCalculation('What is 25 multiplied by 48?');
    expect(mult?.answer).toContain('1200');

    const pct = handleCalculation('What is 15% of 200?');
    expect(pct?.answer).toContain('30');

    const conv = handleCalculation('Convert 10 km to miles');
    expect(conv?.answer).toContain('6.21');

    const eq = handleCalculation('Solve 2x + 6 = 14');
    expect(eq?.answer).toContain('4');
  });

  it('rejects unsafe code or shell injection in calculation input', () => {
    const unsafe = handleCalculation('calculate process.exit(1)');
    expect(unsafe).toBeNull();
  });
});

describe('LUNIP v0.2.0 Question & Command Router', () => {
  it('routes greetings, date/time, calculations, translations, and summarizations to ANSWER', () => {
    const greeting = routeUserInput('Hello LUNIP');
    expect(greeting.kind).toBe('ANSWER');
    expect(greeting.category).toBe('GREETING');

    const dt = routeUserInput('What time is it?');
    expect(dt.kind).toBe('ANSWER');
    expect(dt.category).toBe('DATE_TIME');

    const calc = routeUserInput('What is 25 multiplied by 48?');
    expect(calc.kind).toBe('ANSWER');
    expect(calc.category).toBe('CALCULATION');

    const tr = routeUserInput('Translate good morning into Telugu');
    expect(tr.kind).toBe('ANSWER');
    expect(tr.category).toBe('TRANSLATION');

    const sum = routeUserInput(
      'Summarize: LUNIP is an offline-first Windows desktop agent. It processes voice locally. It automates desktop workflows safely.'
    );
    expect(sum.kind).toBe('ANSWER');
    expect(sum.category).toBe('TEXT_SUMMARIZATION');
  });

  it('answers local knowledge & explanation questions and routes unknown live queries to NEEDS_RESEARCH', () => {
    const ai = routeUserInput('Explain artificial intelligence.');
    expect(ai.kind).toBe('ANSWER');
    expect(ai.category).toBe('EXPLANATION');
    if (ai.kind === 'ANSWER') {
      expect(ai.payload.answer.toLowerCase()).toContain('intelligence');
    }

    const liveNews = routeUserInput('What is happening in technology today?');
    expect(liveNews.kind).toBe('NEEDS_RESEARCH');
    expect(liveNews.category).toBe('GENERAL_KNOWLEDGE');

    const president = routeUserInput('Who is the president of India?');
    expect(president.kind).toBe('NEEDS_RESEARCH');
  });

  it('routes weather with city to NEEDS_RESEARCH and asks for city when missing', () => {
    const withCity = routeUserInput('What is the weather in Hyderabad?');
    expect(withCity.kind).toBe('NEEDS_RESEARCH');
    expect(withCity.category).toBe('WEATHER');
    if (withCity.kind === 'NEEDS_RESEARCH') {
      expect(withCity.city?.toLowerCase()).toBe('hyderabad');
    }

    const noCity = routeUserInput("What's the weather?");
    expect(noCity.kind).toBe('ANSWER');
    expect(noCity.category).toBe('WEATHER');
    if (noCity.kind === 'ANSWER') {
      expect(noCity.payload.answer.toLowerCase()).toContain('which city');
    }
  });

  it('supports conversational follow-up context and clearing history', () => {
    const ctx = new ConversationContextManager();
    const first = routeUserInput('What is machine learning?', ctx);
    expect(first.kind).toBe('ANSWER');
    if (first.kind === 'ANSWER') {
      ctx.addTurn({
        role: 'user',
        text: 'What is machine learning?',
        category: first.category,
      });
      ctx.addTurn({
        role: 'assistant',
        text: first.payload.answer,
        category: first.category,
        topic: first.payload.topic,
      });
    }

    const example = routeUserInput('Give me an example.', ctx);
    expect(example.kind).toBe('ANSWER');
    expect(example.category).toBe('FOLLOW_UP_QUESTION');
    if (example.kind === 'ANSWER') {
      expect(example.payload.answer.toLowerCase()).toContain('example');
    }

    const simple = routeUserInput('Explain it in simple words.', ctx);
    expect(simple.kind).toBe('ANSWER');
    expect(simple.category).toBe('FOLLOW_UP_QUESTION');

    ctx.clear();
    expect(ctx.getTurns()).toHaveLength(0);
    expect(ctx.lastTopic).toBeUndefined();
  });

  it('separates answering from executing and preserves English/Tenglish desktop commands', () => {
    const q = routeUserInput('What is artificial intelligence?');
    expect(q.kind).toBe('ANSWER');

    const cmd = routeUserInput('Open Chrome');
    expect(cmd.kind).toBe('COMMAND');
    expect(cmd.category).toBe('APPLICATION_COMMAND');
    if (cmd.kind === 'COMMAND') {
      expect(cmd.plan.steps[0].intent).toBe('OPEN_APPLICATION');
    }

    const tenglish = routeUserInput('Chrome open cheyyi');
    expect(tenglish.kind).toBe('COMMAND');
    if (tenglish.kind === 'COMMAND') {
      expect(tenglish.plan.steps[0].intent).toBe('OPEN_APPLICATION');
    }

    const search = routeUserInput('Search for India vs Sri Lanka match');
    expect(search.kind).toBe('COMMAND');
    expect(search.category).toBe('WEB_SEARCH');

    const battery = routeUserInput('What is my battery status?');
    expect(battery.kind).toBe('COMMAND');
    expect(battery.category).toBe('SYSTEM_INFORMATION');
  });
});
