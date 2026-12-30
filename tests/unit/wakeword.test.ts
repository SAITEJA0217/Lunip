import { describe, expect, it } from 'vitest';
import { parseWakeWordTranscript, routeUserInput } from '@avesya/core';

describe('LUNIP v0.3.0 — Hey Luni Wake-Word Voice Commands', () => {
  it('recognizes wake-only phrase and pronunciation variants', () => {
    expect(parseWakeWordTranscript('Hey Luni')).toEqual({ type: 'WAKE_ONLY' });
    expect(parseWakeWordTranscript('Hey Looni!')).toEqual({ type: 'WAKE_ONLY' });
  });

  it('strips wake-word prefix and passes inline commands to the intelligence router', () => {
    const chrome = parseWakeWordTranscript('Hey Luni, open Chrome');
    expect(chrome).toEqual({ type: 'COMMAND', commandText: 'open Chrome' });
    if (chrome.type === 'COMMAND') {
      const routed = routeUserInput(chrome.commandText);
      expect(routed.kind).toBe('COMMAND');
      expect(routed.category).toBe('APPLICATION_COMMAND');
    }

    const ai = parseWakeWordTranscript('Hey Luni, what is artificial intelligence?');
    expect(ai).toEqual({
      type: 'COMMAND',
      commandText: 'what is artificial intelligence?',
    });
    if (ai.type === 'COMMAND') {
      const routed = routeUserInput(ai.commandText);
      expect(routed.kind).toBe('ANSWER');
      expect(routed.category).toBe('GENERAL_KNOWLEDGE');
    }

    const note = parseWakeWordTranscript('Hey Luni, create a note');
    expect(note).toEqual({ type: 'COMMAND', commandText: 'create a note' });
  });

  it('recognizes Goodbye Luni, Stop listening, and Cancel', () => {
    expect(parseWakeWordTranscript('Goodbye Luni')).toEqual({ type: 'GOODBYE' });
    expect(parseWakeWordTranscript('Stop listening')).toEqual({ type: 'STOP_LISTENING' });
    expect(parseWakeWordTranscript('Cancel')).toEqual({ type: 'CANCEL' });
  });
});
