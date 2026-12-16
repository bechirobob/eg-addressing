'use client';

import { motion } from 'motion/react';
import type { MouseEventHandler, ReactNode } from 'react';

import { ease } from '../../lib/motion';
import { useReducedMotion } from '../../lib/use-reduced-motion';

type Tone = 'primary' | 'secondary';

const TONE_CLASS: Record<Tone, string> = {
  primary: 'primary-action home-action home-action-primary',
  secondary: 'secondary-action home-action home-action-secondary',
};

// The official geometry guard keeps transitions out of the stylesheet, so the homepage actions
// carry their motion here: a tint wipes in from the left under the label while the pointer is on
// the action, and a press shrinks it slightly.
function useInteraction() {
  const reduce = useReducedMotion();
  return {
    reduce,
    motionProps: {
      initial: 'rest',
      animate: 'rest',
      whileHover: 'hover',
      whileTap: reduce ? undefined : { scale: 0.97 },
    } as const,
  };
}

function Fill({ reduce }: { reduce: boolean }) {
  return (
    <motion.span
      className="home-action-fill"
      aria-hidden="true"
      style={{ originX: 0 }}
      variants={{ rest: { scaleX: 0 }, hover: { scaleX: 1 } }}
      transition={reduce ? { duration: 0 } : { duration: 0.32, ease: ease.wipe }}
    />
  );
}

/** A chevron that dips while the pointer is on an action that moves down the page. */
function DownChevron({ reduce }: { reduce: boolean }) {
  return (
    <motion.svg
      className="home-action-icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      focusable="false"
      variants={{ rest: { y: 0 }, hover: reduce ? { y: 0 } : { y: [0, 3, 0], transition: { duration: 0.9, ease: 'easeInOut', repeat: Infinity } } }}
    >
      <path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </motion.svg>
  );
}

export function HomeActionLink({ href, tone, down, className, children }: { href: string; tone: Tone; down?: boolean; className?: string; children: ReactNode }) {
  const { reduce, motionProps } = useInteraction();
  return (
    <motion.a href={href} className={`${TONE_CLASS[tone]}${className ? ` ${className}` : ''}`} {...motionProps}>
      <Fill reduce={reduce} />
      <span>{children}</span>
      {down ? <DownChevron reduce={reduce} /> : null}
    </motion.a>
  );
}

export function HomeActionButton({
  type = 'button',
  tone,
  pressed,
  className,
  onClick,
  children,
}: {
  type?: 'button' | 'submit';
  tone: Tone;
  pressed?: boolean;
  className?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  children: ReactNode;
}) {
  const { reduce, motionProps } = useInteraction();
  return (
    <motion.button type={type} className={`${TONE_CLASS[tone]}${className ? ` ${className}` : ''}`} aria-pressed={pressed} onClick={onClick} {...motionProps}>
      <Fill reduce={reduce} />
      <span>{children}</span>
    </motion.button>
  );
}
