import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export type AgentOrbState =
  | 'idle'
  | 'listening'
  | 'understanding'
  | 'thinking'
  | 'researching'
  | 'executing'
  | 'speaking'
  | 'success'
  | 'error';

interface AgentOrbProps {
  state: AgentOrbState;
  size?: 'md' | 'lg';
}

export const AgentOrb: React.FC<AgentOrbProps> = ({ state, size = 'lg' }) => {
  const reduced = useReducedMotion();
  const dim = size === 'lg' ? 168 : 104;

  const ringColor =
    state === 'error'
      ? 'border-rose-500/60'
      : state === 'success'
      ? 'border-[#D4AF37]/80'
      : state === 'executing' || state === 'speaking'
      ? 'border-[#3B82F6]'
      : state === 'thinking' || state === 'understanding' || state === 'researching'
      ? 'border-[#D4AF37]/70'
      : state === 'listening'
      ? 'border-[#3B82F6]/80'
      : 'border-[#2563EB]/40';

  const coreShadow =
    state === 'error'
      ? '0 0 36px rgba(244,63,94,0.35)'
      : state === 'success'
      ? '0 0 42px rgba(212,175,55,0.35)'
      : state === 'listening' || state === 'executing' || state === 'speaking'
      ? '0 0 48px rgba(37,99,235,0.55)'
      : state === 'researching' || state === 'thinking' || state === 'understanding'
      ? '0 0 38px rgba(212,175,55,0.28)'
      : '0 0 28px rgba(37,99,235,0.28)';

  return (
    <div
      className="relative flex items-center justify-center select-none"
      style={{ width: dim, height: dim }}
      aria-label={`Agent status: ${state}`}
    >
      {/* Outer audio / pulse ring */}
      {!reduced && (state === 'listening' || state === 'executing' || state === 'speaking' || state === 'researching') && (
        <motion.div
          animate={{ scale: [1, 1.24, 1], opacity: [0.5, 0.08, 0.5] }}
          transition={{ duration: state === 'listening' || state === 'speaking' ? 1.6 : 1.1, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-full border border-[#3B82F6]/50"
        />
      )}

      {/* Rotating geometric orbital ring */}
      <motion.div
        animate={
          reduced
            ? undefined
            : {
                rotate:
                  state === 'thinking'
                    ? 360
                    : state === 'executing'
                    ? 360
                    : 360,
              }
        }
        transition={
          reduced
            ? undefined
            : {
                duration:
                  state === 'thinking' || state === 'understanding'
                    ? 3
                    : state === 'executing' || state === 'researching'
                    ? 2
                    : 18,
                repeat: Infinity,
                ease: 'linear',
              }
        }
        className={`absolute inset-2 rounded-full border ${ringColor}`}
        style={{
          borderStyle: state === 'thinking' || state === 'understanding' || state === 'researching' ? 'dashed' : 'solid',
        }}
      >
        {/* Restrained gold orbital node */}
        <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-[#D4AF37]" />
      </motion.div>

      {/* Secondary counter-rotating ring */}
      <motion.div
        animate={reduced ? undefined : { rotate: -360 }}
        transition={
          reduced
            ? undefined
            : {
                duration: state === 'executing' ? 4 : 26,
                repeat: Infinity,
                ease: 'linear',
              }
        }
        className="absolute inset-5 rounded-full border border-[#1E293B]"
      >
        <span className="absolute -bottom-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#3B82F6]" />
      </motion.div>

      {/* Central 3D-inspired core */}
      <motion.div
        animate={
          reduced
            ? undefined
            : {
                scale:
                  state === 'listening' || state === 'speaking'
                    ? [1, 1.07, 1]
                    : state === 'idle'
                    ? [1, 1.025, 1]
                    : 1,
              }
        }
        transition={
          reduced
            ? undefined
            : { duration: state === 'listening' ? 1.4 : 3.6, repeat: Infinity, ease: 'easeInOut' }
        }
        className="relative flex items-center justify-center rounded-full border border-[#2563EB]/50 bg-[#0E1422]"
        style={{
          width: dim * 0.56,
          height: dim * 0.56,
          boxShadow: coreShadow,
          background:
            'radial-gradient(circle at 35% 30%, rgba(59,130,246,0.38), rgba(14,20,34,0.96) 65%, rgba(7,9,15,1) 100%)',
        }}
      >
        <div
          className={`h-3 w-3 rounded-full ${
            state === 'error'
              ? 'bg-rose-400'
              : state === 'success'
              ? 'bg-[#D4AF37]'
              : 'bg-[#3B82F6]'
          }`}
        />
      </motion.div>
    </div>
  );
};
