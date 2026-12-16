'use client';

import { motion, useInView } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { ease } from '../../lib/motion';
import { useReducedMotion } from '../../lib/use-reduced-motion';
import { GateScene, PlateScene, type Gate } from '../HomeScenes';
import { LocalizedText } from '../i18n';
import { HomeActionLink } from './HomeAction';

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

type Note = { x: number; y: number; text: string; detail: string };

/**
 * A photograph with callouts: a ring on each thing the text names and a line from it down out of
 * the photo to its label underneath, so nothing covers the picture. Ring positions are in the
 * photo's pixels. Labels sit left to right in the order of their rings, and each line drops at a
 * depth of its own so no two lines share a stretch. Pointing at a label marks its line.
 */
function AnnotatedPhoto({ src, alt, size, notes }: { src: string; alt: string; size: [number, number]; notes: Note[] }) {
  const figure = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLLIElement | null)[]>([]);
  const reduce = useReducedMotion();
  // The notes draw once most of the photo is on screen, so the reader sees them arrive.
  const seen = useInView(frame, { once: true, amount: 0.6 });
  const shown = seen || reduce;
  const [marked, setMarked] = useState<number | null>(null);
  const [lines, setLines] = useState<{ ring: [number, number]; path: string }[]>([]);
  const order = useMemo(() => notes.map((_, index) => index).sort((a, b) => notes[a].x - notes[b].x), [notes]);

  useEffect(() => {
    const element = figure.current;
    const photo = frame.current;
    if (!element || !photo) return;
    const measure = () => {
      const box = element.getBoundingClientRect();
      const image = photo.getBoundingClientRect();
      setLines(
        order.map((noteIndex, column) => {
          const note = notes[noteIndex];
          const x = image.left - box.left + (note.x / size[0]) * image.width;
          const y = image.top - box.top + (note.y / size[1]) * image.height;
          const label = labels.current[column]?.getBoundingClientRect();
          const labelX = label ? label.left - box.left + 0.75 : x;
          const labelY = label ? label.top - box.top : y;
          const turn = image.bottom - box.top + 6 + column * 4;
          // Drawn from the label up to the point it names.
          return { ring: [x, y], path: `M${labelX} ${labelY} V${turn} H${x} V${y + 6}` };
        }),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [notes, order, size]);

  // Each note in turn, left to right: its label appears, its line climbs to the point, the ring lands.
  const at = (column: number) => 0.15 + column * 0.45;
  const timing = (delay: number, rest: object) => (reduce ? { duration: 0 } : { delay, ...rest });

  return (
    <figure ref={figure} className="annotated-photo">
      <div ref={frame} className="annotated-photo-frame" style={{ aspectRatio: `${size[0]} / ${size[1]}` }}>
        <img src={src} alt={alt} width={size[0]} height={size[1]} />
      </div>
      <svg className="photo-callouts" aria-hidden="true" focusable="false">
        {lines.map((line, column) => (
          <g key={order[column]} className={marked === column ? 'is-marked' : undefined}>
            {['photo-callout-halo', 'photo-callout-line'].map((name) => (
              <motion.path
                key={name}
                className={name}
                d={line.path}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={shown ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
                transition={timing(at(column) + 0.2, { pathLength: { duration: 0.65, ease: ease.settle }, opacity: { duration: 0.01 } })}
              />
            ))}
            <motion.circle
              className="photo-callout-ring"
              cx={line.ring[0]}
              cy={line.ring[1]}
              r={6}
              initial={{ opacity: 0, scale: 0.3 }}
              animate={shown ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.3 }}
              transition={timing(at(column) + 0.8, { type: 'spring', stiffness: 520, damping: 15 })}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            />
          </g>
        ))}
      </svg>
      <figcaption>
        <ol className="photo-callout-labels" style={{ '--callouts': notes.length } as CSSProperties}>
          {order.map((noteIndex, column) => {
            const note = notes[noteIndex];
            return (
              <motion.li
                key={note.text}
                ref={(element) => {
                  labels.current[column] = element;
                }}
                className={marked === column ? 'is-marked' : undefined}
                initial={{ opacity: 0 }}
                animate={{ opacity: shown ? 1 : 0 }}
                transition={timing(at(column), { duration: 0.3 })}
                onPointerEnter={() => setMarked(column)}
                onPointerLeave={() => setMarked(null)}
              >
                <b>{note.text}</b>
                <span className="photo-callout-detail">{note.detail}</span>
              </motion.li>
            );
          })}
        </ol>
      </figcaption>
    </figure>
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
          The open map of Equatorial Guinea has {STREET_KM.toLocaleString('en')} km of residential streets, and only {NAMED_KM} km of them have a name. You can&apos;t number
          houses on a street that has no name, so we give the spot itself a code.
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
        src="/images/home-problem-street.webp"
        alt="A quiet junction where two paved lanes meet, with a row of similar white-walled houses and metal gates and no street sign or house number"
        size={[1536, 1024]}
        notes={[
          { x: 1390, y: 640, text: 'A street with no name', detail: 'No sign at the corner, and nothing on the map either.' },
          { x: 783, y: 520, text: 'A gate with no number', detail: 'You could stand at the right gate and never know it.' },
          { x: 455, y: 375, text: 'Which house is it?', detail: 'They all look alike, and nothing tells you which is which.' },
        ]}
      />
    </section>
  );
}

const FIXES = [
  {
    today: 'You give directions by landmarks: the blue gate after the pharmacy.',
    fix: (
      <>
        You give one code,{' '}
        <span className="fix-code">
          <span className="code-part-region">BI</span>
          <span className="code-part-dash">-</span>
          <span className="code-part-area">CNZA</span>
          <span className="code-part-dash">-</span>
          <span className="code-part-spot">6847</span>
        </span>
        , and everyone who reads it finds the same house.
      </>
    ),
  },
  { today: "With no street name, there's nothing to put a number on.", fix: "The grid doesn't need streets. It covers the whole country in 5\u00a0m squares." },
  { today: 'Nothing at the gate says which house it is.', fix: 'A plate at the gate shows the code. Scan its QR code to check the address in the public register.' },
];

/** What the code changes, set against how a place is found today. */
export function SolutionSection() {
  return (
    <section className="home-fixes" aria-labelledby="fixes-title">
      <Reveal>
        <h2 id="fixes-title">What a code changes</h2>
      </Reveal>
      <table className="fix-table">
        <thead>
          <tr>
            <th scope="col">Today</th>
            <th scope="col">With a code</th>
          </tr>
        </thead>
        <tbody>
          {FIXES.map((row, index) => (
            <tr key={row.today}>
              <td data-label="Today">{row.today}</td>
              <td data-label="With a code">
                <Reveal delay={0.15 + index * 0.1}>{row.fix}</Reveal>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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
        <p>These three gates sit about 10&nbsp;m apart on the same row of squares. Walk from one to the next and only the column changes: 45, 47, 49.</p>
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
    body: 'At your gate, on your own or with an agent, open Register a location. Your phone adds its GPS reading and how accurate it is.',
    photo: {
      src: '/images/home-step-capture.webp',
      alt: 'A woman holding her phone points at the white gate of a house',
      notes: [
        { x: 773, y: 500, text: 'GPS from her phone', detail: 'Taken right where she stands.' },
        { x: 1338, y: 304, text: 'This gate gets the code', detail: 'The code names the 5\u00a0m square the gate stands in.' },
      ],
    },
  },
  {
    title: 'An officer checks it',
    body: "An authorized officer compares your GPS point, your entrance photo and your details. If that isn't enough, they come and see the place.",
    photo: {
      src: '/images/home-step-review.webp',
      alt: 'A field officer photographs the entrance gate of a house with a tablet',
      notes: [
        { x: 640, y: 420, text: 'A photo of the entrance', detail: 'It goes into the request as proof.' },
        { x: 1160, y: 480, text: 'Matched to the GPS point', detail: 'The photo has to show the place the phone reported.' },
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
        <p>A code on its own is just a spot on the map. It becomes your address once the register has checked it and published it for your entrance.</p>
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
            plate={{ left: 680, right: 776, top: 356, bottom: 412 }}
            code="RM-PEVE-1160"
            label="A garden gate with the address code RM-PEVE-1160 on the plate beside it"
          />
          <div className="home-journey-copy">
            <span className="home-step-number" aria-hidden="true">
              3
            </span>
            <h3>The code is published</h3>
            <p>Once it&apos;s approved, that code is your entrance&apos;s official address. It&apos;s in the public register, and it can go on the plate by your gate.</p>
          </div>
        </li>
      </ol>
      <div className="home-journey-actions">
        <HomeActionLink href="/geotag" tone="primary">
          <LocalizedText k="homeRegisterAction" />
        </HomeActionLink>
        <HomeActionLink href="/track" tone="secondary">
          <LocalizedText k="homeTrackAction" />
        </HomeActionLink>
      </div>
    </section>
  );
}
