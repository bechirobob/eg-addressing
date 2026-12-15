'use client';

import { motion, useInView, useMotionValue, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react';
import { useRef, type CSSProperties } from 'react';

import { ease } from '../../lib/motion';
import { useReducedMotion } from '../../lib/use-reduced-motion';
import { BeCoreOpsSignature } from '../brand/BeCoreOps';
import { Emblem } from '../Emblem';
import { SKYLINE_COLUMNS, SKYLINE_ROWS } from './skyline-blocks';

// The national flag's colours, one for each word of the motto: Unidad green, Paz blue, Justicia red.
const MOTTO = ['Unidad', 'Paz', 'Justicia'];
const MOTTO_COLOURS = ['#3E9A00', '#0073CE', '#E32118'];

/**
 * The national motto, each word in a colour of the flag. A bar in the word's colour sweeps across
 * it, the word appears under the bar, and the bar pulls away to the right, one word after another.
 */
function FlagMotto() {
  const reduce = useReducedMotion();
  return (
    <motion.p key={String(reduce)} className="flag-motto" lang="es" initial={reduce ? false : 'hidden'} whileInView="shown" viewport={{ once: true, margin: '0px 0px -8% 0px' }}>
      <span className="visually-hidden">Unidad, Paz, Justicia</span>
      <span aria-hidden="true">
        {MOTTO.map((word, index) => {
          const at = 0.1 + index * 0.18;
          return (
            <span key={word}>
              <span className="flag-motto-word">
                <motion.span style={{ color: MOTTO_COLOURS[index] }} variants={{ hidden: { opacity: 0 }, shown: { opacity: 1, transition: { delay: at + 0.42, duration: 0.01 } } }}>
                  {word}
                  {index < MOTTO.length - 1 ? <span className="flag-motto-comma">,</span> : null}
                </motion.span>
                <motion.span
                  className="flag-motto-bar"
                  style={{ background: MOTTO_COLOURS[index], originX: 0 }}
                  variants={{
                    hidden: { scaleX: 0 },
                    shown: { scaleX: [0, 1, 1, 0], originX: [0, 0, 1, 1], transition: { delay: at, duration: 0.95, times: [0, 0.44, 0.56, 1], ease: [ease.wipe, 'linear', ease.wipe] } },
                  }}
                />
              </span>
              {index < MOTTO.length - 1 ? ' ' : null}
            </span>
          );
        })}
      </span>
    </motion.p>
  );
}

/**
 * Malabo's waterfront built from squares, each one a 5 m spot of the grid. The columns rise from
 * the ground when the footer comes into view, the cathedral's spires last; one square stays lit
 * in the spot colour.
 */
function Skyline() {
  const ref = useRef<SVGSVGElement>(null);
  const seen = useInView(ref, { once: true, margin: '0px 0px -10% 0px' });
  const columns = SKYLINE_COLUMNS.length;
  return (
    <svg ref={ref} className={`skyline${seen ? ' is-risen' : ''}`} viewBox={`0 0 ${columns} ${SKYLINE_ROWS}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      {SKYLINE_COLUMNS.map((cells, column) => {
        const height = cells.lastIndexOf('1') + 1;
        return (
          <g key={column} className="skyline-column" style={{ '--rise': `${Math.round(Math.abs(column - columns / 2) * 9 + height * 14)}ms` } as CSSProperties}>
            {[...cells].map((cell, row) =>
              cell === '1' ? <rect key={row} x={column + 0.08} y={SKYLINE_ROWS - row - 1 + 0.08} width={0.84} height={0.84} /> : null,
            )}
          </g>
        );
      })}
      <rect className="skyline-spot" x={57.08} y={SKYLINE_ROWS - 4 + 0.08} width={0.84} height={0.84} />
    </svg>
  );
}

type Pointer = { x: number; y: number } | null;

// Letters within this many letter-heights of a mouse pointer are pushed away from it, at most
// PUSH letter-heights, and spring back when it leaves.
const REACH = 0.9;
const PUSH = 0.12;
const REPEL = { stiffness: 220, damping: 16, mass: 0.6 };

function Letter({ char, progress, index, pointer }: { char: string; progress: MotionValue<number>; index: number; pointer: MotionValue<Pointer> }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  // Later letters travel further, so the name gathers from the right as the page reaches its end.
  const x = useTransform(progress, [0, 1], reduce ? ['0em', '0em'] : [`${0.5 + index * 0.32}em`, '0em']);
  const pushX = useSpring(0, REPEL);
  const pushY = useSpring(0, REPEL);

  useMotionValueEvent(pointer, 'change', (at) => {
    const box = ref.current?.getBoundingClientRect();
    if (reduce || !at || !box) {
      pushX.set(0);
      pushY.set(0);
      return;
    }
    const dx = box.left + box.width / 2 - at.x;
    const dy = box.top + box.height / 2 - at.y;
    const distance = Math.hypot(dx, dy) || 1;
    const force = Math.max(0, 1 - distance / (box.height * REACH)) ** 2;
    pushX.set((dx / distance) * force * box.height * PUSH);
    pushY.set((dy / distance) * force * box.height * PUSH);
  });

  return (
    <motion.span ref={ref} className="giant-name-letter" style={{ x }}>
      <motion.span className="giant-name-letter-inner" style={{ x: pushX, y: pushY }}>
        {char}
      </motion.span>
    </motion.span>
  );
}

/** The service's name across the full width, cut by the bottom of the page. */
function GiantName({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end end'] });
  const pointer = useMotionValue<Pointer>(null);
  return (
    <p
      ref={ref}
      className="giant-name"
      onPointerMove={(event) => event.pointerType === 'mouse' && pointer.set({ x: event.clientX, y: event.clientY })}
      onPointerLeave={() => pointer.set(null)}
    >
      <span className="visually-hidden">{text}</span>
      <span aria-hidden="true" className="giant-name-letters">
        {Array.from(text).map((char, index) => (
          <Letter key={index} char={char} progress={scrollYProgress} index={index} pointer={pointer} />
        ))}
      </span>
    </p>
  );
}

const SERVICES = [
  { href: '/geotag', label: 'Register a location' },
  { href: '/issue', label: 'Check address code' },
  { href: '/track', label: 'Track request' },
];

/**
 * Homepage foot: the skyline of squares, the coat of arms over the national motto it carries, the
 * public services, the sources, and the company signature. The service's name appears once, set
 * large at the very bottom.
 */
export function HomeFooter() {
  return (
    <footer className="home-footer">
      <Skyline />
      <div className="home-footer-inner">
        <div className="home-footer-grid">
          <div className="home-footer-brand">
            <Emblem height={72} />
            <FlagMotto />
          </div>
          <nav aria-label="Public services">
            <h2>Services</h2>
            <ul>
              {SERVICES.map((service) => (
                <li key={service.href}>
                  <a href={service.href}>{service.label}</a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="home-footer-sources">
            <h2>Sources</h2>
            <p>Map data &copy; OpenStreetMap contributors. Street figures from the OpenStreetMap extract for Equatorial Guinea, December 2026.</p>
          </div>
        </div>
        <div className="home-footer-bar" data-morph-host>
          <p>EG Addressing · Republic of Equatorial Guinea</p>
          <BeCoreOpsSignature height={18} />
        </div>
      </div>
      <GiantName text="EG Addressing" />
    </footer>
  );
}
