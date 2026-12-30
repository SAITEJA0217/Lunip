import type { ConversationTurn, QuestionCategory } from '@avesya/shared';

export class ConversationContextManager {
  private turns: ConversationTurn[] = [];
  private maxTurns: number;
  public lastTopic?: string;
  public lastCategory?: QuestionCategory;

  constructor(maxTurns = 10) {
    this.maxTurns = maxTurns;
  }

  addTurn(turn: Omit<ConversationTurn, 'id' | 'timestamp'> & { topic?: string }) {
    this.turns.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      role: turn.role,
      text: turn.text,
      category: turn.category,
      sources: turn.sources,
      answerStatus: turn.answerStatus,
    });
    if (turn.topic) {
      this.lastTopic = turn.topic;
    }
    if (turn.category) {
      this.lastCategory = turn.category;
    }
    if (this.turns.length > this.maxTurns) {
      this.turns = this.turns.slice(-this.maxTurns);
    }
  }

  getTurns(): ConversationTurn[] {
    return [...this.turns];
  }

  clear(): void {
    this.turns = [];
    this.lastTopic = undefined;
    this.lastCategory = undefined;
  }
}
