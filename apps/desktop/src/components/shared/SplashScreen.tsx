import React from 'react';
import { motion } from 'framer-motion';
import { LunipLogo } from './LunipLogo';

export const SplashScreen: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  React.useEffect(() => {
    const timer = setTimeout(onComplete, 800);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#07090F]"
    >
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col items-center gap-4 text-center"
      >
        <LunipLogo size={68} />
        <div>
          <h1 className="font-display text-2xl font-bold tracking-[0.22em] text-[#F8FAFC]">
            LUNIP
          </h1>
          <p className="mt-1.5 text-xs font-medium tracking-wider text-[#3B82F6]">
            Intelligence, Within Reach.
          </p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
            A product by InternLink
          </p>
        </div>
        <div className="mt-2 h-0.5 w-36 overflow-hidden rounded-full bg-[#0E1422]">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '0%' }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            className="h-full w-full bg-[#2563EB]"
          />
        </div>
      </motion.div>
    </motion.div>
  );
};
