'use client';

import { motion, useInView, useMotionValue, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react';
import { useRef, type CSSProperties } from 'react';

import { ease } from '../../lib/motion';
import { useReducedMotion } from '../../lib/use-reduced-motion';
import { BeCoreOpsSignature } from '../brand/BeCoreOps';
import { Emblem } from '../Emblem';
import { REGISTRY_DASHBOARD_PATH } from '../site-data';
import { CloudSky, type CloudSkyColours } from './CloudSky';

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

// The sky is the white page. These tones only tint the clouds' shaded undersides a cool grey, so they
// read as mist on the mountain and never as a warm smudge.
const SKY: CloudSkyColours = { zenith: '#c9dcef', horizon: '#e3edf7', cloud: '#ffffff' };

// The skyline picture's shape. Palms stand at fractions of its width, their height a fraction of
// its height, so they keep their spots at every screen width.
const SKYLINE_ASPECT = 2206 / 510;
const PALMS = [
  { x: 19.4, height: 40, crown: 'palm-crown', sway: 5.6 },
  { x: 35.9, height: 33, crown: 'palm-crown-b', sway: 4.8 },
  { x: 56.4, height: 39, crown: 'palm-crown', sway: 6.2 },
  { x: 88.3, height: 35, crown: 'palm-crown-b', sway: 5.2 },
];

/**
 * Malabo's waterfront under Pico Basilé, with the twin spires of the cathedral, in layers on the
 * white page: the mountain, clouds drifting across it, the town, and the palms. It rises out of the
 * footer's rule the first time it comes into view, then the palms grow along the waterfront and
 * sway in the wind.
 */
function Skyline() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  return (
    <div ref={ref} className="skyline">
      <motion.div
        key={String(reduce)}
        className={seen ? 'skyline-scene is-seen' : 'skyline-scene'}
        initial={reduce ? false : { clipPath: 'inset(100% 0 0 0)' }}
        animate={seen || reduce ? { clipPath: 'inset(0% 0 0 0)' } : undefined}
        transition={{ duration: 1.2, ease: ease.settle }}
      >
        <img className="skyline-layer" src="/images/footer/malabo-mountain.webp" alt="" width={2206} height={510} loading="lazy" decoding="async" />
        <CloudSky className="skyline-clouds" colours={SKY} density={85} size={95} shadow={20} />
        <img className="skyline-layer" src="/images/footer/malabo-town.webp" alt="" width={2206} height={510} loading="lazy" decoding="async" />
        {PALMS.map((palm, index) => (
          <span
            key={palm.x}
            className="skyline-palm"
            style={{ '--x': `${palm.x}%`, '--h': `${palm.height / SKYLINE_ASPECT}cqi`, '--i': index, '--sway': `${palm.sway}s` } as CSSProperties}
          >
            <img className="skyline-palm-trunk" src="/images/footer/palm-trunk.svg" alt="" loading="lazy" />
            <img className="skyline-palm-crown" src={`/images/footer/${palm.crown}.svg`} alt="" loading="lazy" />
          </span>
        ))}
      </motion.div>
    </div>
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

/** The company's name across the full width, cut by the bottom of the page. */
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
 * Homepage foot: Malabo's skyline, the company's word to the people and the Government, the coat
 * of arms over the national motto it carries, the public services, the sources, and the company
 * signature. The company's name is set large at the very bottom. The coat of arms and the signature
 * lead back to the top of the home page, like the lockup in the header.
 */
export function HomeFooter() {
  return (
    <footer className="home-footer">
      <Skyline />
      <div className="home-footer-inner">
        <section className="home-offer" aria-labelledby="offer-title">
          <h2 id="offer-title" className="home-offer-title">
            From <b>BeCoreOps</b> to the people and Government of Equatorial Guinea
          </h2>
          <p className="home-offer-lead">We built EG Addressing so every entrance in the country can have an address, whether its street has a name or not.</p>
          <dl className="home-offer-list">
            <div>
              <dt>For residents</dt>
              <dd>Register your entrance from your phone. Once an officer approves it, you have an address you can give to anyone.</dd>
            </div>
            <div>
              <dt>For the Government</dt>
              <dd>One national register of addresses, and the tools your officers use to check every request before it&apos;s published.</dd>
              <dd>
                <a className="home-offer-link" href={REGISTRY_DASHBOARD_PATH}>
                  Open the registry console demonstration
                </a>{' '}
                to see those tools at work on simulated data.
              </dd>
            </div>
          </dl>
        </section>
        <div className="home-footer-grid">
          <div className="home-footer-brand">
            <a href="/" className="home-footer-home" aria-label="EG Addressing home">
              <Emblem height={72} />
            </a>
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
          <a href="/" className="home-footer-home" aria-label="Developed by BeCoreOps. EG Addressing home">
            <BeCoreOpsSignature height={18} />
          </a>
        </div>
      </div>
      <GiantName text="BeCoreOps" />
    </footer>
  );
}
