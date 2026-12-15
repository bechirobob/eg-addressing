'use client';

import { motion, useInView, useScroll, useTransform } from 'motion/react';
import { useRef, type CSSProperties, type ReactNode } from 'react';

import { ease } from '../../lib/motion';
import { useReducedMotion } from '../../lib/use-reduced-motion';
import { GateScene, PlateScene, type Gate } from '../HomeScenes';
import { LocalizedText } from '../i18n';

/** Content uncovered by a wipe from the left as it scrolls into view. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={reduce ? 'still' : 'moving'}
      className={className}
      initial={reduce ? false : { clipPath: 'inset(0 100% 0 0)', opacity: 0 }}
      whileInView={{ clipPath: 'inset(0 0% 0 0)', opacity: 1 }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: 0.9, ease: ease.wipe, delay }}
    >
      {children}
    </motion.div>
  );
}

type Note = { x: number; y: number; text: string; side: 'left' | 'right' };

/**
 * A photograph that eases in from a slight zoom as it scrolls through the window, with numbered
 * notes pinned to the things the text talks about. Note positions are in the photo's pixels.
 */
function AnnotatedPhoto({ src, alt, size, notes }: { src: string; alt: string; size: [number, number]; notes: Note[] }) {
  const frame = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: frame, offset: ['start end', 'center center'] });
  const scale = useTransform(scrollYProgress, [0, 1], reduce ? [1, 1] : [1.12, 1]);
  return (
    <motion.div ref={frame} className="annotated-photo" style={{ aspectRatio: `${size[0]} / ${size[1]}` }} initial="hidden" whileInView="shown" viewport={{ once: true, margin: '0px 0px -25% 0px' }}>
      <motion.img src={src} alt={alt} width={size[0]} height={size[1]} style={{ scale }} />
      {notes.map((note, index) => (
        <motion.span
          key={note.text}
          className={`photo-note photo-note-${note.side}`}
          style={{ left: `${(note.x / size[0]) * 100}%`, top: `${(note.y / size[1]) * 100}%` } as CSSProperties}
          // The variants stay under reduced motion: the server renders the hidden state, and the
          // notes must still be revealed, only without the motion.
          variants={{ hidden: { opacity: 0, scale: 0.6 }, shown: { opacity: 1, scale: 1, transition: reduce ? { duration: 0 } : { delay: 0.5 + index * 0.45, duration: 0.45, ease: ease.settle } } }}
        >
          <span className="photo-note-pin" aria-hidden="true">
            {index + 1}
          </span>
          <span className="photo-note-text">{note.text}</span>
        </motion.span>
      ))}
    </motion.div>
  );
}

const STREET_KM = 1345;
const NAMED_KM = 21;

export function ProblemSection() {
  const reduce = useReducedMotion();
  return (
    <section className="home-problem" aria-labelledby="problem-title">
      <div className="home-problem-copy">
        <Reveal>
          <h2 id="problem-title">Most streets have no name</h2>
        </Reveal>
        <p>
          Of the {STREET_KM.toLocaleString('en')} km of residential streets on the open map of Equatorial Guinea, {NAMED_KM} km have a name. With no street to number,
          a house needs another way to be found. The code names the spot itself.
        </p>
        <figure className="street-bar">
          <div className="street-bar-track" role="img" aria-label={`${NAMED_KM} of ${STREET_KM.toLocaleString('en')} km of residential streets have a name`}>
            <motion.span className="street-bar-named" style={{ width: `${(NAMED_KM / STREET_KM) * 100}%`, originX: 0 }} initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={reduce ? { duration: 0 } : { duration: 0.8, ease: ease.wipe, delay: 0.3 }} />
          </div>
          <figcaption>
            <span>
              <b className="street-bar-key-named">{NAMED_KM} km</b> named
            </span>
            <span>
              <b>{(STREET_KM - NAMED_KM).toLocaleString('en')} km</b> without a name
            </span>
          </figcaption>
          <p className="street-bar-source">OpenStreetMap extract for Equatorial Guinea, December 2026.</p>
        </figure>
      </div>
      <AnnotatedPhoto
        src="/images/home-problem-lane.webp"
        alt="A courier on a motorbike stopped at the junction of two residential lanes, checking his phone"
        size={[1536, 1024]}
        notes={[
          { x: 250, y: 700, text: 'A street with no name', side: 'right' },
          { x: 270, y: 420, text: 'A gate with no number', side: 'right' },
          { x: 1040, y: 400, text: 'Which house is it?', side: 'left' },
        ]}
      />
    </section>
  );
}

// Three neighbouring homes, each with its own gate. Their codes are real spots in Malabo about
// 10 m apart, west to east, so only the last digits change from home to home.
const NEIGHBOURS = {
  src: '/images/home-homes.webp',
  size: [1920, 1024] as [number, number],
  gates: [
    { x: 1041, y: 570, w: 175, h: 206, code: 'BI-CNZA-6845' },
    { x: 1379, y: 570, w: 193, h: 206, code: 'BI-CNZA-6847' },
    { x: 1697, y: 570, w: 195, h: 206, code: 'BI-CNZA-6849' },
  ] satisfies Gate[],
};

export function NeighboursSection() {
  // The scene's tiles and marks are CSS animations; they wait until the scene is on screen.
  const frame = useRef<HTMLDivElement>(null);
  const seen = useInView(frame, { once: true, margin: '0px 0px -20% 0px' });
  return (
    <section className="home-neighbours" aria-labelledby="neighbours-title">
      <div className="home-neighbours-copy">
        <Reveal>
          <h2 id="neighbours-title">Next door has its own code</h2>
        </Reveal>
        <p>These three gates stand about 10 m apart in the same row of squares, so only the column changes: 45, 47, 49.</p>
      </div>
      <div ref={frame} className={`home-neighbours-frame${seen ? ' is-seen' : ''}`}>
        <GateScene className="home-neighbours-scene" {...NEIGHBOURS} view={[860, 380, 1060, 560]} align="xMidYMid" origin={[1460, 680]} fontSize={30} />
      </div>
    </section>
  );
}

const JOURNEY = [
  {
    title: 'Stand at the entrance',
    body: 'The resident, or an agent with them, opens Register a location at the gate. The phone adds its GPS reading and how sure it is.',
    photo: {
      src: '/images/home-step-capture.webp',
      alt: 'A woman outside the white gate of her home holds up her phone to capture its location',
      notes: [
        { x: 560, y: 450, text: 'GPS reading from the phone', side: 'right' as const },
        { x: 1250, y: 800, text: 'The entrance gets the code', side: 'left' as const },
      ],
    },
  },
  {
    title: 'An officer checks it',
    body: 'An authorized officer compares the point, the entrance photo and the details, and visits the place when the evidence is not enough.',
    photo: {
      src: '/images/home-step-review.webp',
      alt: 'A field officer photographs the entrance gate of a house with a tablet',
      notes: [
        { x: 650, y: 400, text: 'Entrance photo for the record', side: 'right' as const },
        { x: 1180, y: 590, text: 'Checked against the GPS point', side: 'left' as const },
      ],
    },
  },
];

export function JourneySection() {
  return (
    <section className="home-journey" aria-labelledby="journey-title">
      <div className="home-journey-head">
        <Reveal>
          <h2 id="journey-title">
            <LocalizedText k="homeWorkflowTitle" />
          </h2>
        </Reveal>
        <p>Any square has a code. An address is a code the register has checked and published for one entrance.</p>
      </div>
      <ol className="home-journey-steps">
        {JOURNEY.map((step, index) => (
          <li key={step.title}>
            <AnnotatedPhoto src={step.photo.src} alt={step.photo.alt} size={[1536, 1024]} notes={step.photo.notes} />
            <div className="home-journey-copy">
              <span className="home-step-number" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </div>
          </li>
        ))}
        <li>
          <PlateScene
            className="home-workflow-photo"
            src="/images/home-gate.webp"
            size={[1536, 1024]}
            plate={{ left: 690, right: 770, middle: 361 }}
            code="RM-PEVE-1160"
            label="A garden gate with the address code RM-PEVE-1160 on the plate beside it"
          />
          <div className="home-journey-copy">
            <span className="home-step-number" aria-hidden="true">
              3
            </span>
            <h3>The code is published</h3>
            <p>Once approved, the code is the entrance&apos;s address in the register, and it can go on a plate at the gate.</p>
          </div>
        </li>
      </ol>
    </section>
  );
}
