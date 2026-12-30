import type { AnswerPayload } from '@avesya/shared';

export interface KnowledgeProvider {
  readonly id: string;
  readonly name: string;
  readonly offlineCapable: boolean;
  isAvailable(): Promise<boolean>;
  answerQuestion(
    question: string,
    context?: { topic?: string; detailLevel?: 'simple' | 'detailed' | 'example' | 'steps' }
  ): Promise<AnswerPayload | null>;
}

export interface LocalAiModelInfo {
  available: boolean;
  modelPath?: string;
  modelName?: string;
  reason?: string;
}

export interface LocalAiProvider extends KnowledgeProvider {
  detectLocalModel(): Promise<LocalAiModelInfo>;
}

export class NullLocalAiProvider implements LocalAiProvider {
  readonly id = 'optional-local-gguf';
  readonly name = 'Optional Local AI Provider (GGUF)';
  readonly offlineCapable = true;

  async detectLocalModel(): Promise<LocalAiModelInfo> {
    return {
      available: false,
      reason:
        'No optional local GGUF language model is installed. LUNIP operates with its deterministic local engine and optional web research.',
    };
  }

  async isAvailable(): Promise<boolean> {
    return false;
  }

  async answerQuestion(): Promise<AnswerPayload | null> {
    return null;
  }
}
