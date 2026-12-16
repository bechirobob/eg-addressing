"use client";

import { motion, stagger, useAnimate, useInView, type AnimationSequence, type Variants } from 'motion/react';
import { useEffect, useId, useRef } from 'react';

import { ease } from "@/lib/motion";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { MOTTO_CURSOR, MOTTO_GLYPHS, WORDMARK_CURSOR, WORDMARK_GLYPHS, WORDMARK_GREEN, WORDMARK_INK, WORDMARK_VIEWBOX } from "./becoreops-glyphs";

// Morph geometry, in wordmark units. The box reaches 4 units above the wordmark's viewBox for the
// dots on i and j, and 10 below for the descenders of p and j.
const BOX_TOP = 60;
const BOX_HEIGHT = 122;
const WORD_WIDTH = 830;
const MOTTO_WIDTH = 1180.6;
const OFF = 'translateX(-101%)';
const FLAG = { green: '#3E9A00', white: '#FFFFFF', red: '#E32118', blue: '#0073CE' };
// How far below the box the film entrance starts each glyph, in wordmark units.
const RISE = 130;
// The motto is Spanish on every page, so the word before it is too: "por la unidad, la paz y la
// justicia".
const MOTTO_LEAD = 'por';

const RATIO = 830 / 108;

// The company's film opens the same way: ink glyphs rise out of a clip one after another, the
// green dot and slash land a beat later, then the cursor block blinks.
const glyph: Variants = {
  hidden: { y: 130 },
  shown: ({ i, green }: { i: number; green: boolean }) => ({
    y: 0,
    transition: { duration: 0.8, ease: ease.expoOut, delay: green ? 0.42 + (i % 3) * 0.05 : 0.05 + i * 0.04 },
  }),
  lively: ({ i }: { i: number }) => ({
    y: [0, -14, 0],
    transition: { duration: 0.5, delay: i * 0.025, ease: ease.settle },
  }),
};

const cursor: Variants = {
  hidden: { opacity: 0 },
  shown: {
    opacity: [0, 1, 1, 0, 0, 1, 1, 0, 0, 1],
    transition: { delay: 0.55, duration: 2.2, times: [0, 0.01, 0.2, 0.21, 0.36, 0.37, 0.55, 0.56, 0.72, 0.73], ease: "linear" },
  },
  lively: { opacity: [1, 0, 1, 0, 1], transition: { duration: 0.6, ease: "linear" } },
};

/**
 * The BeCoreOps wordmark ("be.core/ops" and the cursor block), drawn from the company's own
 * outlines. It rises in once when the console opens, and again while the pointer is over it.
 */
export function BeCoreOpsMark({ height = 18, className = "" }: { height?: number; className?: string }) {
  const clip = useId().replace(/:/g, "");
  const reduce = useReducedMotion();
  const width = Math.round(height * RATIO * 10) / 10;
  return (
    <motion.svg
      // Remounts when the motion preference resolves after hydration, so it starts finished then.
      key={reduce ? "still" : "moving"}
      viewBox={WORDMARK_VIEWBOX}
      width={width}
      height={height}
      role="img"
      aria-label="BeCoreOps"
      className={`block shrink-0 overflow-visible ${className}`}
      initial={reduce ? false : "hidden"}
      animate="shown"
      whileHover={reduce ? undefined : "lively"}
    >
      <defs>
        <clipPath id={clip}>
          <rect x="30" y="50" width="850" height="124" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        {WORDMARK_GLYPHS.map((g, i) => (
          <motion.path key={i} d={g.d} fill={g.green ? WORDMARK_GREEN : WORDMARK_INK} custom={{ i, green: g.green }} variants={reduce ? undefined : glyph} />
        ))}
        <motion.rect {...WORDMARK_CURSOR} fill={WORDMARK_GREEN} variants={reduce ? undefined : cursor} />
      </g>
    </motion.svg>
  );
}

function MarkLayer({
  name,
  width,
  unit,
  glyphs,
  cursor,
  ink,
}: {
  name: 'word' | 'motto';
  width: number;
  unit: number;
  glyphs: { d: string; green: boolean }[];
  cursor: typeof WORDMARK_CURSOR;
  ink: string;
}) {
  const film = name === 'word';
  return (
    <svg
      data-layer={name}
      viewBox={`36 ${BOX_TOP} ${width} ${BOX_HEIGHT}`}
      width={width * unit}
      height={BOX_HEIGHT * unit}
      aria-hidden="true"
      className="becoreops-layer"
      style={name === 'motto' ? { opacity: 0 } : undefined}
    >
      {glyphs.map((glyph, index) => (
        <path
          key={index}
          data-glyph={glyph.green ? 'green' : 'ink'}
          d={glyph.d}
          fill={glyph.green ? WORDMARK_GREEN : ink}
          style={film ? { transform: `translateY(${RISE}px)` } : undefined}
        />
      ))}
      <g data-caret style={film ? { opacity: 0 } : undefined}>
        <rect {...cursor} fill={WORDMARK_GREEN} className="caret-blink" />
      </g>
    </svg>
  );
}

/**
 * The company's signature: "Developed by" and the BeCoreOps wordmark, whose glyphs rise in one by
 * one the way the company's film opens. After a beat the national flag sweeps across the whole
 * signature and leaves "por" and the national motto in the same letterforms, then sweeps back.
 * Plays when it first scrolls into view and again while the pointer is over it.
 */
export function BeCoreOpsSignature({ height = 18, tone = 'ink', lead = 'Developed by' }: { height?: number; tone?: 'ink' | 'paper'; lead?: string }) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const reduce = useReducedMotion();
  const seen = useInView(scope, { once: true, margin: '0px 0px -24px 0px' });
  const busy = useRef(false);
  const unit = height / 108;
  const ink = tone === 'paper' ? '#ffffff' : WORDMARK_INK;

  useEffect(() => {
    const element = scope.current;
    if (!element) return;
    const glyphs = [...element.querySelectorAll<SVGPathElement>('[data-layer=word] [data-glyph]')];
    const caret = element.querySelector<SVGGElement>('[data-layer=word] [data-caret]');
    const leadBox = element.querySelector<HTMLElement>('[data-lead]');
    const leadText = (show: 'word' | 'motto') => element.querySelector<HTMLElement>(`[data-lead-text=${show}]`);
    if (reduce) {
      glyphs.forEach((glyph) => (glyph.style.transform = 'none'));
      if (caret) caret.style.opacity = '1';
      return;
    }
    if (!seen) return;
    if (leadBox) leadBox.style.width = `${leadText('word')?.offsetWidth ?? 0}px`;

    let alive = true;
    const wait = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    const sweepTo = (show: 'word' | 'motto'): AnimationSequence => {
      const hide = show === 'word' ? 'motto' : 'word';
      return [
        ['[data-band]', { x: ['-101%', '0%'] }, { duration: 0.5, ease: ease.wipe, delay: stagger(0.07) }],
        ['[data-hoist]', { x: ['-101%', '0%'] }, { duration: 0.5, ease: ease.wipe, at: '-0.36' }],
        [`[data-layer=${hide}]`, { opacity: 0 }, { duration: 0.001 }],
        [`[data-layer=${show}]`, { opacity: 1 }, { duration: 0.001, at: '<' }],
        [`[data-lead-text=${hide}]`, { opacity: 0 }, { duration: 0.001, at: '<' }],
        [`[data-lead-text=${show}]`, { opacity: 1 }, { duration: 0.001, at: '<' }],
        ...(leadBox ? ([[leadBox, { width: leadText(show)?.offsetWidth ?? 0 }, { duration: 0.35, ease: ease.wipe, at: '<' }]] as AnimationSequence) : []),
        ['[data-box]', { width: (show === 'motto' ? MOTTO_WIDTH : WORD_WIDTH) * unit }, { duration: 0.35, ease: ease.wipe, at: '<' }],
        ['[data-band]', { x: '101%' }, { duration: 0.6, ease: ease.wipe, delay: stagger(0.07) }],
        ['[data-hoist]', { x: '101%' }, { duration: 0.6, ease: ease.wipe, at: '-0.46' }],
      ];
    };
    const cycle = async (hold: number) => {
      busy.current = true;
      await animate(sweepTo('motto'));
      if (alive) await wait(hold);
      if (alive) await animate(sweepTo('word'));
      busy.current = false;
    };
    // Ink glyphs rise one after another, the green dot and slash land a beat later, then the
    // cursor block appears and blinks.
    const film = async () => {
      await Promise.all(
        glyphs.map((glyph, index) =>
          animate(glyph, { y: [RISE, 0] }, { duration: 0.8, ease: ease.expoOut, delay: glyph.dataset.glyph === 'green' ? 0.42 + (index % 3) * 0.05 : 0.05 + index * 0.04 }),
        ),
      );
      if (caret) await animate(caret, { opacity: 1 }, { duration: 0.001 });
    };
    const run = async () => {
      busy.current = true;
      await film();
      if (alive) await wait(2.2);
      if (alive) await cycle(3.2);
    };
    run();

    const host = element.closest<HTMLElement>('[data-morph-host]') ?? element;
    const onEnter = () => {
      if (!busy.current) cycle(1.6);
    };
    host.addEventListener('pointerenter', onEnter);
    return () => {
      alive = false;
      host.removeEventListener('pointerenter', onEnter);
    };
  }, [reduce, seen, unit, animate, scope]);

  return (
    <span ref={scope} role="img" aria-label={`${lead} BeCoreOps`} className={`becoreops becoreops-${tone}`}>
      <span data-lead aria-hidden="true" className="becoreops-lead">
        <span data-lead-text="word">{lead}</span>
        <span data-lead-text="motto" lang="es" style={{ opacity: 0 }}>
          {MOTTO_LEAD}
        </span>
      </span>
      <span data-box className="becoreops-box" style={{ width: WORD_WIDTH * unit, height: BOX_HEIGHT * unit, marginTop: -4 * unit, marginBottom: -10 * unit }}>
        <MarkLayer name="word" width={WORD_WIDTH} unit={unit} glyphs={WORDMARK_GLYPHS} cursor={WORDMARK_CURSOR} ink={ink} />
        <MarkLayer name="motto" width={MOTTO_WIDTH} unit={unit} glyphs={MOTTO_GLYPHS} cursor={MOTTO_CURSOR} ink={ink} />
      </span>
      {/* The flag covers the whole signature, so the words and the mark change under one sweep. */}
      <span aria-hidden="true" className="becoreops-flag" style={{ top: -4 * unit, bottom: -10 * unit }}>
        <span data-band className="becoreops-band becoreops-band-green" style={{ background: FLAG.green, transform: OFF }} />
        <span data-band className="becoreops-band becoreops-band-white" style={{ background: FLAG.white, transform: OFF }} />
        <span data-band className="becoreops-band becoreops-band-red" style={{ background: FLAG.red, transform: OFF }} />
        <span data-hoist className="becoreops-hoist" style={{ transform: OFF }}>
          <span style={{ width: BOX_HEIGHT * unit * 0.5, background: FLAG.blue, clipPath: 'polygon(0 0, 100% 50%, 0 100%)' }} />
        </span>
      </span>
    </span>
  );
}
