export interface WhisperModelSpec {
  id: 'ggml-tiny.en' | 'ggml-base' | 'ggml-small';
  name: string;
  fileName: string;
  languages: string[];
  sizeMb: number;
  license: string;
  downloadUrl: string;
}

export const WHISPER_MODELS: WhisperModelSpec[] = [
  {
    id: 'ggml-tiny.en',
    name: 'Whisper Tiny (English)',
    fileName: 'ggml-tiny.en.bin',
    languages: ['en'],
    sizeMb: 75,
    license: 'MIT (OpenAI Whisper / whisper.cpp)',
    downloadUrl: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin',
  },
  {
    id: 'ggml-base',
    name: 'Whisper Base (Multilingual EN + TE)',
    fileName: 'ggml-base.bin',
    languages: ['en', 'te'],
    sizeMb: 142,
    license: 'MIT (OpenAI Whisper / whisper.cpp)',
    downloadUrl: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin',
  },
  {
    id: 'ggml-small',
    name: 'Whisper Small (High Accuracy EN + TE)',
    fileName: 'ggml-small.bin',
    languages: ['en', 'te'],
    sizeMb: 466,
    license: 'MIT (OpenAI Whisper / whisper.cpp)',
    downloadUrl: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin',
  },
];

export function selectModelForLanguage(lang: 'en' | 'te' | 'te-en' | 'auto'): WhisperModelSpec {
  if (lang === 'en') {
    return WHISPER_MODELS[0];
  }
  return WHISPER_MODELS[1];
}
