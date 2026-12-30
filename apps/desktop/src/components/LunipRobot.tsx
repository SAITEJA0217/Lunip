import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type MotionValue,
  type Variants,
} from 'framer-motion';
import type { AgentOrbState } from './agent/AgentOrb';
import './LunipRobot.css';

export type LunipRobotProps = {
  state: AgentOrbState;
  size?: number;
  compact?: boolean;
  isSpeaking?: boolean;
  showMicrocopy?: boolean;
  className?: string;
};

const STATE_MICROCOPY: Partial<Record<AgentOrbState, string>> = {
  listening: "I'm listening!",
  understanding: 'Understanding...',
  thinking: 'Let me think...',
  researching: 'Searching the internet...',
  executing: 'On it!',
  speaking: 'Speaking...',
  success: 'Done!',
  error: 'Could you clarify that?',
};

export const MAX_GAZE_X = 4.5;
export const MAX_GAZE_Y = 3.2;

let hasPlayedOpeningGreeting = false;

export function resetOpeningGreetingForTests(): void {
  hasPlayedOpeningGreeting = false;
}

export function isEyeTrackingEnabled(state: AgentOrbState, animateMotion: boolean): boolean {
  if (!animateMotion) return false;
  return state === 'idle' || state === 'understanding' || state === 'executing';
}

export function clampGazeOffset(
  normX: number,
  normY: number
): { x: number; y: number } {
  const cx = Math.max(-1, Math.min(1, normX));
  const cy = Math.max(-1, Math.min(1, normY));
  return {
    x: Number((cx * MAX_GAZE_X).toFixed(2)),
    y: Number((cy * MAX_GAZE_Y).toFixed(2)),
  };
}

export const HEAD_VARIANTS: Variants = {
  static: { x: 0, y: 0, rotate: 0, scale: 1 },
  idle: {
    x: 0,
    y: [0, -6, 0],
    rotate: [-0.8, 0.8, -0.8],
    scale: 1,
    transition: { duration: 3.8, repeat: Infinity, ease: 'easeInOut' as const },
  },
  listening: {
    x: 0,
    y: [0, -3, 0],
    rotate: [-2.8, 2.8, -2.8],
    scale: 1.02,
    transition: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' as const },
  },
  understanding: {
    x: 0,
    y: -2,
    rotate: 1.5,
    scale: 1.03,
    transition: { type: 'spring', stiffness: 210, damping: 18 },
  },
  thinking: {
    x: 0,
    y: -5,
    rotate: -3.5,
    scale: 1,
    transition: { type: 'spring', stiffness: 170, damping: 18 },
  },
  researching: {
    x: [-2, 2, -2],
    y: [0, -3, 0],
    rotate: 0,
    scale: 1,
    transition: { duration: 2.0, repeat: Infinity, ease: 'easeInOut' as const },
  },
  executing: {
    x: 0,
    y: [0, -4, 0],
    rotate: [-1, 1, -1],
    scale: 1.02,
    transition: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' as const },
  },
  speaking: {
    x: 0,
    y: [0, -3.5, 0],
    rotate: [-1.2, 1.2, -1.2],
    scale: 1.01,
    transition: { duration: 1.6, repeat: Infinity, ease: 'easeInOut' as const },
  },
  success: {
    x: 0,
    y: [0, -10, 0],
    rotate: [0, -2.5, 2.5, 0],
    scale: [1, 1.05, 1],
    transition: { duration: 0.85, repeat: 1, ease: 'easeInOut' as const },
  },
  error: {
    x: 0,
    y: 2,
    rotate: -4,
    scale: 0.99,
    transition: { type: 'spring', stiffness: 200, damping: 18 },
  },
};

export const RobotAura: React.FC<{
  state: AgentOrbState;
  compact?: boolean;
  animateMotion: boolean;
}> = ({ state, compact, animateMotion }) => {
  if (compact) return null;

  const ringStroke =
    state === 'error'
      ? '#F43F5E'
      : state === 'success'
      ? '#D4AF37'
      : '#38BDF8';

  return (
    <motion.g
      animate={
        animateMotion
          ? {
              opacity: state === 'idle' ? [0.45, 0.7, 0.45] : [0.65, 0.95, 0.65],
              scaleX: state === 'listening' ? [1, 1.07, 1] : [1, 1.03, 1],
            }
          : { opacity: 0.6 }
      }
      transition={
        animateMotion
          ? { duration: state === 'listening' ? 1.6 : 3.2, repeat: Infinity, ease: 'easeInOut' as const }
          : undefined
      }
      style={{ transformOrigin: '100px 172px' }}
    >
      <ellipse
        cx="100"
        cy="172"
        rx="54"
        ry="10"
        fill="none"
        stroke={ringStroke}
        strokeWidth="1.6"
        strokeOpacity="0.55"
      />
      <ellipse
        cx="100"
        cy="172"
        rx="36"
        ry="5.5"
        fill="none"
        stroke="#2563EB"
        strokeWidth="1.2"
        strokeOpacity="0.7"
      />
      <circle cx="46" cy="172" r="2" fill="#D4AF37" opacity="0.85" />
      <circle cx="154" cy="172" r="2" fill="#D4AF37" opacity="0.85" />
    </motion.g>
  );
};

export const RobotAntenna: React.FC<{
  state: AgentOrbState;
  animateMotion: boolean;
}> = ({ state, animateMotion }) => {
  const isPulsing =
    state === 'thinking' || state === 'researching' || state === 'listening';
  const orbColor = state === 'error' ? '#F43F5E' : '#38BDF8';

  return (
    <g>
      <rect x="93" y="31" width="14" height="5" rx="2.5" fill="#D4AF37" />
      <rect x="98" y="16" width="4" height="16" rx="2" fill="#CBD5E1" />
      <motion.circle
        cx="100"
        cy="13"
        r="6.5"
        fill={orbColor}
        animate={
          animateMotion
            ? {
                scale: isPulsing ? [1, 1.32, 1] : [1, 1.1, 1],
                opacity: isPulsing ? [0.75, 1, 0.75] : [0.85, 1, 0.85],
              }
            : { scale: 1, opacity: 0.95 }
        }
        transition={
          animateMotion
            ? { duration: isPulsing ? 1.1 : 2.8, repeat: Infinity, ease: 'easeInOut' as const }
            : undefined
        }
        style={{ transformOrigin: '100px 13px' }}
      />
      <circle cx="98.2" cy="11" r="2" fill="#F8FAFC" opacity="0.85" />
    </g>
  );
};

export const RobotShell: React.FC<{
  shellGradId: string;
  earGradId: string;
  compact?: boolean;
}> = ({ shellGradId, earGradId, compact }) => (
  <g>
    <rect
      x={compact ? '22' : '20'}
      y="76"
      width="15"
      height="46"
      rx="7.5"
      fill={`url(#${earGradId})`}
      stroke="#D4AF37"
      strokeWidth="1.2"
    />
    <rect x={compact ? '25' : '23'} y="88" width="3" height="22" rx="1.5" fill="#38BDF8" opacity="0.8" />

    <rect
      x={compact ? '163' : '165'}
      y="76"
      width="15"
      height="46"
      rx="7.5"
      fill={`url(#${earGradId})`}
      stroke="#D4AF37"
      strokeWidth="1.2"
    />
    <rect x={compact ? '172' : '174'} y="88" width="3" height="22" rx="1.5" fill="#38BDF8" opacity="0.8" />

    <rect
      x="30"
      y="35"
      width="140"
      height="118"
      rx="52"
      fill={`url(#${shellGradId})`}
      stroke="#CBD5E1"
      strokeWidth="1.4"
    />
    <path
      d="M 74 42 Q 100 38 126 42"
      fill="none"
      stroke="#D4AF37"
      strokeWidth="1.6"
      strokeLinecap="round"
      opacity="0.75"
    />
  </g>
);

export const RobotFace: React.FC<{ visorGradId: string }> = ({ visorGradId }) => (
  <g>
    <rect
      x="42"
      y="53"
      width="116"
      height="84"
      rx="36"
      fill={`url(#${visorGradId})`}
      stroke="#1E293B"
      strokeWidth="2"
    />
    <path
      d="M 58 64 Q 100 56 142 64"
      fill="none"
      stroke="#F8FAFC"
      strokeWidth="2.2"
      strokeLinecap="round"
      opacity="0.16"
    />
  </g>
);

export const RobotEyes: React.FC<{
  state: AgentOrbState;
  isBlinking: boolean;
  animateMotion: boolean;
  gazeX: MotionValue<number>;
  gazeY: MotionValue<number>;
}> = ({ state, isBlinking, animateMotion, gazeX, gazeY }) => {
  const isHappy = state === 'success';
  const isError = state === 'error';
  const eyeColor = isError ? '#F43F5E' : '#38BDF8';
  const glowClass = isError ? 'luni-eye-glow-error' : 'luni-eye-glow';

  if (isHappy) {
    return (
      <g className={glowClass}>
        <motion.path
          d="M 65 92 Q 77 77 89 92"
          fill="none"
          stroke={eyeColor}
          strokeWidth="5.2"
          strokeLinecap="round"
          initial={{ pathLength: 0.4, opacity: 0.6 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.25 }}
        />
        <motion.path
          d="M 111 92 Q 123 77 135 92"
          fill="none"
          stroke={eyeColor}
          strokeWidth="5.2"
          strokeLinecap="round"
          initial={{ pathLength: 0.4, opacity: 0.6 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.25 }}
        />
      </g>
    );
  }

  const eyeScaleY = isBlinking
    ? 0.1
    : state === 'listening'
    ? 1.12
    : state === 'understanding'
    ? 0.78
    : state === 'thinking'
    ? 0.86
    : state === 'executing'
    ? 0.84
    : state === 'error'
    ? 0.75
    : 1;

  const eyeScaleX = state === 'listening' ? 1.07 : 1;

  const eyeAnimate = !animateMotion
    ? { scaleY: eyeScaleY, scaleX: eyeScaleX, x: 0, y: state === 'thinking' ? -4 : 0 }
    : state === 'researching'
    ? {
        x: [-5.5, 5.5, -5.5],
        y: 0,
        scaleY: eyeScaleY,
        scaleX: eyeScaleX,
      }
    : state === 'thinking'
    ? {
        x: 2.5,
        y: -4.5,
        scaleY: eyeScaleY,
        scaleX: eyeScaleX,
      }
    : state === 'speaking'
    ? {
        x: [-1.5, 1.5, -1.5],
        y: [0, -1, 0],
        scaleY: eyeScaleY,
        scaleX: eyeScaleX,
      }
    : {
        x: 0,
        y: 0,
        scaleY: eyeScaleY,
        scaleX: eyeScaleX,
      };

  const eyeTransition =
    state === 'researching' && animateMotion
      ? {
          x: { duration: 1.4, repeat: Infinity, ease: 'easeInOut' as const },
          scaleY: { duration: 0.12 },
        }
      : state === 'speaking' && animateMotion
      ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' as const }
      : { duration: 0.18, ease: 'easeOut' as const };

  return (
    <motion.g
      className={glowClass}
      style={{ x: gazeX, y: gazeY }}
    >
      <motion.g
        animate={eyeAnimate}
        transition={eyeTransition}
        style={{ transformOrigin: '77px 89px' }}
      >
        <ellipse cx="77" cy="89" rx="11.5" ry="15" fill={eyeColor} />
        {!isBlinking && <circle cx="73" cy="83" r="3" fill="#F8FAFC" opacity="0.85" />}
      </motion.g>

      <motion.g
        animate={eyeAnimate}
        transition={eyeTransition}
        style={{ transformOrigin: '123px 89px' }}
      >
        <ellipse cx="123" cy="89" rx="11.5" ry="15" fill={eyeColor} />
        {!isBlinking && <circle cx="119" cy="83" r="3" fill="#F8FAFC" opacity="0.85" />}
      </motion.g>

      {isError && (
        <>
          <line x1="66" y1="73" x2="86" y2="78" stroke="#07090F" strokeWidth="4" strokeLinecap="round" />
          <line x1="134" y1="73" x2="114" y2="78" stroke="#07090F" strokeWidth="4" strokeLinecap="round" />
          <circle cx="144" cy="64" r="3" fill="#F43F5E" />
        </>
      )}
    </motion.g>
  );
};

export const RobotMouth: React.FC<{
  state: AgentOrbState;
  isSpeaking: boolean;
  animateMotion: boolean;
}> = ({ state, isSpeaking, animateMotion }) => {
  const speakingActive = state === 'speaking' || isSpeaking;
  const mouthColor = state === 'error' ? '#F43F5E' : '#38BDF8';

  if (speakingActive) {
    return (
      <motion.ellipse
        cx="100"
        cy="118"
        rx="8.5"
        fill={mouthColor}
        animate={
          animateMotion
            ? { ry: [2.5, 6.2, 3, 5.5, 2.5], rx: [8.5, 7, 9, 7.5, 8.5] }
            : { ry: 4.5, rx: 8 }
        }
        transition={
          animateMotion
            ? { duration: 0.55, repeat: Infinity, ease: 'easeInOut' as const }
            : undefined
        }
      />
    );
  }

  const mouthPath =
    state === 'success'
      ? 'M 86 114 Q 100 126 114 114'
      : state === 'error'
      ? 'M 90 121 Q 100 115 110 121'
      : state === 'thinking' || state === 'researching'
      ? 'M 93 118 Q 100 118 107 118'
      : 'M 90 115 Q 100 122 110 115';

  return (
    <motion.path
      d={mouthPath}
      fill="none"
      stroke={mouthColor}
      strokeWidth="3.4"
      strokeLinecap="round"
      animate={{ d: mouthPath }}
      transition={{ duration: 0.22 }}
    />
  );
};

export const LunipRobot: React.FC<LunipRobotProps> = ({
  state,
  size = 168,
  compact = false,
  isSpeaking = false,
  showMicrocopy = false,
  className = '',
}) => {
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isBlinking, setIsBlinking] = useState(false);
  const [greetingHappy, setGreetingHappy] = useState(false);
  const [isWindowVisible, setIsWindowVisible] = useState(
    typeof document === 'undefined' ? true : !document.hidden
  );

  // Spring-driven gaze tracking (zero React rerenders on pointermove)
  const rawGazeX = useMotionValue(0);
  const rawGazeY = useMotionValue(0);
  const gazeX = useSpring(rawGazeX, { stiffness: 180, damping: 22, mass: 0.6 });
  const gazeY = useSpring(rawGazeY, { stiffness: 180, damping: 22, mass: 0.6 });

  useEffect(() => {
    const onVisibility = () => {
      const visible = !document.hidden;
      setIsWindowVisible(visible);
      if (!visible) {
        rawGazeX.set(0);
        rawGazeY.set(0);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [rawGazeX, rawGazeY]);

  const animateMotion = !reduced && isWindowVisible;
  const baseState: AgentOrbState = isSpeaking && state === 'idle' ? 'speaking' : state;
  const effectiveState: AgentOrbState =
    greetingHappy && baseState === 'idle' ? 'success' : baseState;

  // One-time opening greeting sequence: appear -> blink -> brief happy smile -> idle
  useEffect(() => {
    if (!animateMotion || hasPlayedOpeningGreeting) return;
    hasPlayedOpeningGreeting = true;

    const t1 = setTimeout(() => setIsBlinking(true), 320);
    const t2 = setTimeout(() => {
      setIsBlinking(false);
      setGreetingHappy(true);
    }, 470);
    const t3 = setTimeout(() => setGreetingHappy(false), 1250);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [animateMotion]);

  // Natural idle blinking only (never interrupts active expressions)
  useEffect(() => {
    if (!animateMotion || effectiveState !== 'idle') {
      setIsBlinking(false);
      return;
    }

    let blinkResetTimer: ReturnType<typeof setTimeout> | undefined;
    const interval = setInterval(() => {
      setIsBlinking(true);
      blinkResetTimer = setTimeout(() => setIsBlinking(false), 140);
    }, 5200);

    return () => {
      clearInterval(interval);
      if (blinkResetTimer) clearTimeout(blinkResetTimer);
    };
  }, [animateMotion, effectiveState]);

  // Reset gaze whenever tracking is disabled by an active expression
  useEffect(() => {
    if (!isEyeTrackingEnabled(effectiveState, animateMotion)) {
      rawGazeX.set(0);
      rawGazeY.set(0);
    }
  }, [effectiveState, animateMotion, rawGazeX, rawGazeY]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch') return;
      if (!isEyeTrackingEnabled(effectiveState, animateMotion)) return;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const normX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const normY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      const clamped = clampGazeOffset(normX, normY);
      rawGazeX.set(clamped.x);
      rawGazeY.set(clamped.y);
    },
    [effectiveState, animateMotion, rawGazeX, rawGazeY]
  );

  const resetGaze = useCallback(() => {
    rawGazeX.set(0);
    rawGazeY.set(0);
  }, [rawGazeX, rawGazeY]);

  const shellGradId = `luni-shell-${uid}`;
  const visorGradId = `luni-visor-${uid}`;
  const earGradId = `luni-ear-${uid}`;

  const microcopy = STATE_MICROCOPY[baseState];
  const showWaves =
    animateMotion && (effectiveState === 'listening' || effectiveState === 'speaking' || isSpeaking);

  return (
    <motion.div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetGaze}
      onPointerCancel={resetGaze}
      initial={animateMotion ? { opacity: 0, scale: 0.94, y: 6 } : false}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' as const }}
      className={`luni-container ${className}`}
      data-state={effectiveState}
      style={{ width: size, minHeight: compact ? size : size + (showMicrocopy ? 24 : 0) }}
      role="img"
      aria-label={`LUNI assistant status: ${effectiveState}`}
    >
      <div className="luni-ambient-glow" />

      <svg
        viewBox={compact ? '14 4 172 158' : '8 0 184 186'}
        width={size}
        height={compact ? size : Math.round(size * 0.96)}
        className="luni-svg"
      >
        <defs>
          <linearGradient id={shellGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id={visorGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0E1422" />
            <stop offset="55%" stopColor="#07090F" />
            <stop offset="100%" stopColor="#05070C" />
          </linearGradient>
          <linearGradient id={earGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
        </defs>

        <RobotAura state={effectiveState} compact={compact} animateMotion={animateMotion} />

        {showWaves && (
          <g>
            <motion.path
              d="M 14 82 Q 6 98 14 114"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.4"
              strokeLinecap="round"
              animate={{ opacity: [0.25, 0.95, 0.25], x: [0, -2, 0] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' as const }}
            />
            <motion.path
              d="M 186 82 Q 194 98 186 114"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.4"
              strokeLinecap="round"
              animate={{ opacity: [0.25, 0.95, 0.25], x: [0, 2, 0] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' as const }}
            />
          </g>
        )}

        <motion.g
          variants={HEAD_VARIANTS}
          animate={animateMotion ? effectiveState : 'static'}
          style={{ transformOrigin: '100px 95px' }}
        >
          <RobotAntenna state={effectiveState} animateMotion={animateMotion} />
          <RobotShell shellGradId={shellGradId} earGradId={earGradId} compact={compact} />
          <RobotFace visorGradId={visorGradId} />
          <RobotEyes
            state={effectiveState}
            isBlinking={isBlinking}
            animateMotion={animateMotion}
            gazeX={gazeX}
            gazeY={gazeY}
          />
          <RobotMouth
            state={effectiveState}
            isSpeaking={isSpeaking}
            animateMotion={animateMotion}
          />
        </motion.g>
      </svg>

      {showMicrocopy && !compact && (
        <AnimatePresence mode="wait">
          {microcopy && (
            <motion.span
              key={baseState}
              initial={animateMotion ? { opacity: 0, y: 4 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={animateMotion ? { opacity: 0, y: -4 } : undefined}
              transition={{ duration: 0.2 }}
              className="mt-1 rounded-full border border-[#1E293B] bg-[#0E1422]/90 px-2.5 py-0.5 text-[11px] font-medium text-[#38BDF8]"
            >
              {microcopy}
            </motion.span>
          )}
        </AnimatePresence>
      )}
    </motion.div>
  );
};
