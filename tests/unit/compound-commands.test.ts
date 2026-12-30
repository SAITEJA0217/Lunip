import { describe, expect, it } from 'vitest';
import { parseCommand, parseCommandPlan } from '@avesya/core';
import { validateSafeHttpUrl } from '@avesya/integration-browser';

describe('Compound Command Engine & Natural Language Parsing', () => {
  it('parses primary compound command: Open Chrome and search for India vs Sri Lanka match', () => {
    const plan = parseCommandPlan('Open Chrome and search for India vs Sri Lanka match.');
    expect(plan.type).toBe('COMPOUND');
    expect(plan.steps).toHaveLength(2);
    expect(plan.steps[0].intent).toBe('OPEN_APPLICATION');
    expect(plan.steps[0].entities.application).toBe('chrome');
    expect(plan.steps[1].intent).toBe('WEB_SEARCH');
    expect(plan.steps[1].entities.query).toBe('india vs sri lanka match');
    expect(plan.steps[1].entities.browser).toBe('chrome');
  });

  it('parses additional compound commands and propagates browser/site context', () => {
    const ml = parseCommandPlan('Open Chrome and search for machine learning internships');
    expect(ml.type).toBe('COMPOUND');
    expect(ml.steps[1].entities.query).toBe('machine learning internships');
    expect(ml.steps[1].entities.browser).toBe('chrome');

    const yt = parseCommandPlan('Open YouTube and search for Telugu songs');
    expect(yt.type).toBe('COMPOUND');
    expect(yt.steps[0].intent).toBe('OPEN_WEBSITE');
    expect(yt.steps[1].intent).toBe('WEB_SEARCH');
    expect(yt.steps[1].entities.site).toBe('youtube');
    expect(yt.steps[1].entities.query).toBe('telugu songs');

    const nav = parseCommandPlan('Open Chrome then navigate to github.com');
    expect(nav.type).toBe('COMPOUND');
    expect(nav.steps[1].intent).toBe('OPEN_WEBSITE');
    expect(nav.steps[1].entities.url).toBe('https://github.com');
    expect(nav.steps[1].entities.browser).toBe('chrome');

    const note = parseCommandPlan("Open Notepad and write a note about today's tasks");
    expect(note.type).toBe('COMPOUND');
    expect(note.steps[0].intent).toBe('OPEN_APPLICATION');
    expect(note.steps[0].entities.application).toBe('notepad');
    expect(note.steps[1].intent).toBe('WRITE_NOTE');
    expect(note.steps[1].entities.text).toBe("today's tasks");
  });

  it('supports conjunctions: then, after that, followed by', () => {
    const p1 = parseCommandPlan('Open Calculator after that take a screenshot');
    expect(p1.type).toBe('COMPOUND');
    expect(p1.steps[0].intent).toBe('OPEN_APPLICATION');
    expect(p1.steps[1].intent).toBe('TAKE_SCREENSHOT');

    const p2 = parseCommandPlan('Open Notepad followed by mute my laptop');
    expect(p2.type).toBe('COMPOUND');
    expect(p2.steps[1].intent).toBe('MUTE');
  });

  it('does not split conjunctions inside a search query', () => {
    const plan = parseCommandPlan('Search for AI and ML tutorials');
    expect(plan.type).toBe('SINGLE');
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0].intent).toBe('WEB_SEARCH');
    expect(plan.steps[0].entities.query).toBe('ai and ml tutorials');
  });

  it('supports natural single search and system commands', () => {
    expect(parseCommand('Search for India vs Sri Lanka match').intent).toBe('WEB_SEARCH');
    expect(parseCommand('Google latest AI news').intent).toBe('WEB_SEARCH');
    expect(parseCommand('Find React tutorials').intent).toBe('WEB_SEARCH');
    expect(parseCommand('What is my battery status?').intent).toBe('BATTERY_STATUS');
    expect(parseCommand('Mute my laptop').intent).toBe('MUTE');
  });

  it('handles empty search query and unsafe URLs safely', () => {
    expect(parseCommand('Search for   ').intent).toBe('UNKNOWN');
    expect(() => validateSafeHttpUrl('javascript:alert(1)')).toThrow();
  });

  it('flags invalid steps in compound commands cleanly', () => {
    const badSecond = parseCommandPlan('Open Chrome and frobnicate');
    expect(badSecond.type).toBe('SINGLE');
    // 'frobnicate' is not an action verb, so it doesn't silently run a fake second step
    expect(badSecond.steps[0].entities.application).not.toBe('chrome');
  });

  it('parses discovery commands and contextual folder open', () => {
    expect(parseCommand('Refresh installed applications').intent).toBe('REFRESH_APPS');
    expect(parseCommand('List installed applications').intent).toBe('LIST_APPS');
    const findApp = parseCommand('Is Chrome installed?');
    expect(findApp.intent).toBe('FIND_APP');
    expect(findApp.entities.application).toBe('chrome');

    const folderPlan = parseCommandPlan('Create a folder named AVESYA on Desktop and open it.');
    expect(folderPlan.type).toBe('COMPOUND');
    expect(folderPlan.steps[0].intent).toBe('CREATE_FOLDER');
    expect(folderPlan.steps[0].entities.folder).toBe('Desktop\\avesya');
    expect(folderPlan.steps[1].intent).toBe('OPEN_FOLDER');
    expect(folderPlan.steps[1].entities.folder).toBe('Desktop\\avesya');
  });
});
