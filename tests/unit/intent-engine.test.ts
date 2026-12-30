import { describe, expect, it } from 'vitest';
import { detectLanguage, normalizeText, parseCommand } from '@avesya/core';

describe('Text Normalization & Language Detection', () => {
  it('normalizes whitespace, trailing punctuation, and common speech mistakes', () => {
    expect(normalizeText('  Open   crome! ')).toBe('open chrome');
    expect(normalizeText('Screenshot theeyi?')).toBe('screenshot teeyi');
    expect(normalizeText('Volume thaginchi')).toBe('volume tagginchu');
  });

  it('detects English, Telugu script, and Tenglish correctly', () => {
    expect(detectLanguage('Open Chrome')).toBe('en');
    expect(detectLanguage('స్క్రీన్‌షాట్ తీయి')).toBe('te');
    expect(detectLanguage('Chrome open cheyyi')).toBe('te-en');
    expect(detectLanguage('Volume tagginchu')).toBe('te-en');
  });
});

describe('English Command Parsing', () => {
  it('parses application launch commands with aliases', () => {
    const res = parseCommand('Open VS Code');
    expect(res.intent).toBe('OPEN_APPLICATION');
    expect(res.entities.application).toBe('vscode');
  });

  it('parses folder open and create commands', () => {
    const openDownloads = parseCommand('Open Downloads');
    expect(openDownloads.intent).toBe('OPEN_FOLDER');
    expect(openDownloads.entities.folder).toBe('Downloads');

    const createFolder = parseCommand('Create a folder called Projects');
    expect(createFolder.intent).toBe('CREATE_FOLDER');
    expect(createFolder.entities.folder).toBe('projects');
  });

  it('parses file search and extension search', () => {
    const resume = parseCommand('Find my resume');
    expect(resume.intent).toBe('SEARCH_FILES');
    expect(resume.entities.query).toBe('resume');

    const pdfs = parseCommand('Search for pdf files');
    expect(pdfs.intent).toBe('SEARCH_BY_EXTENSION');
    expect(pdfs.entities.extension).toBe('pdf');
  });

  it('parses system control commands', () => {
    expect(parseCommand('Take a screenshot').intent).toBe('TAKE_SCREENSHOT');
    expect(parseCommand('Increase volume').intent).toBe('VOLUME_UP');
    expect(parseCommand('Lock my computer').intent).toBe('LOCK_COMPUTER');
    expect(parseCommand('Set volume to 65%').entities.level).toBe('65');
  });
});

describe('Telugu & Tenglish Command Parsing', () => {
  it('parses Tenglish commands accurately', () => {
    const chrome = parseCommand('Chrome open cheyyi');
    expect(chrome.intent).toBe('OPEN_APPLICATION');
    expect(chrome.entities.application).toBe('chrome');
    expect(chrome.detectedLanguage).toBe('te-en');

    const yt = parseCommand('YouTube open cheyyi');
    expect(yt.intent).toBe('OPEN_WEBSITE');
    expect(yt.entities.url).toBe('https://www.youtube.com');

    const downloads = parseCommand('Downloads folder open cheyyi');
    expect(downloads.intent).toBe('OPEN_FOLDER');
    expect(downloads.entities.folder).toBe('Downloads');

    expect(parseCommand('Volume tagginchu').intent).toBe('VOLUME_DOWN');
    expect(parseCommand('Screenshot teeyi').intent).toBe('TAKE_SCREENSHOT');
    expect(parseCommand('Computer lock cheyyi').intent).toBe('LOCK_COMPUTER');

    const kotha = parseCommand('Kotha folder Projects create cheyyi');
    expect(kotha.intent).toBe('CREATE_FOLDER');
    expect(kotha.entities.folder).toBe('projects');
  });

  it('parses Telugu script commands', () => {
    expect(parseCommand('వాల్యూమ్ పెంచు').intent).toBe('VOLUME_UP');
    expect(parseCommand('వాల్యూమ్ తగ్గించు').intent).toBe('VOLUME_DOWN');
    expect(parseCommand('స్క్రీన్‌షాట్ తీయి').intent).toBe('TAKE_SCREENSHOT');
    expect(parseCommand('కంప్యూటర్ లాక్ చేయి').intent).toBe('LOCK_COMPUTER');
  });

  it('returns UNKNOWN for unrecognized input without executing anything', () => {
    const unknown = parseCommand('Blah blah random gibberish');
    expect(unknown.intent).toBe('UNKNOWN');
    expect(unknown.confidence).toBe(0);
  });
});
