import { describe, expect, it } from 'vitest';
import {
  clampGazeOffset,
  HEAD_VARIANTS,
  isEyeTrackingEnabled,
  MAX_GAZE_X,
  MAX_GAZE_Y,
} from '../../apps/desktop/src/components/LunipRobot';
import type { AgentOrbState } from '../../apps/desktop/src/components/agent/AgentOrb';

describe('LUNIP v0.2.2 — LUNI Living Expressions & Eye Tracking', () => {
  const allStates: AgentOrbState[] = [
    'idle',
    'listening',
    'understanding',
    'thinking',
    'researching',
    'executing',
    'speaking',
    'success',
    'error',
  ];

  it('defines Framer Motion head variants for all 9 agent states plus static fallback', () => {
    expect(HEAD_VARIANTS).toHaveProperty('static');
    for (const st of allStates) {
      expect(HEAD_VARIANTS).toHaveProperty(st);
    }
  });

  it('clamps cursor eye-tracking offsets strictly within safe visor bounds', () => {
    expect(clampGazeOffset(0, 0)).toEqual({ x: 0, y: 0 });
    expect(clampGazeOffset(5, -5)).toEqual({ x: MAX_GAZE_X, y: -MAX_GAZE_Y });
    expect(clampGazeOffset(-10, 10)).toEqual({ x: -MAX_GAZE_X, y: MAX_GAZE_Y });
    expect(clampGazeOffset(0.5, -0.5)).toEqual({
      x: Number((0.5 * MAX_GAZE_X).toFixed(2)),
      y: Number((-0.5 * MAX_GAZE_Y).toFixed(2)),
    });
  });

  it('disables eye tracking during conflicting active expressions and reduced motion', () => {
    expect(isEyeTrackingEnabled('idle', true)).toBe(true);
    expect(isEyeTrackingEnabled('understanding', true)).toBe(true);
    expect(isEyeTrackingEnabled('executing', true)).toBe(true);

    expect(isEyeTrackingEnabled('listening', true)).toBe(false);
    expect(isEyeTrackingEnabled('thinking', true)).toBe(false);
    expect(isEyeTrackingEnabled('researching', true)).toBe(false);
    expect(isEyeTrackingEnabled('speaking', true)).toBe(false);
    expect(isEyeTrackingEnabled('success', true)).toBe(false);
    expect(isEyeTrackingEnabled('error', true)).toBe(false);

    // Reduced motion / hidden window disables tracking in all states
    expect(isEyeTrackingEnabled('idle', false)).toBe(false);
  });
});
