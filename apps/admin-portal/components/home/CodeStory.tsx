'use client';

import type { Map as LeafletMap } from 'leaflet';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { EXAMPLE_LOCATION_CODE, areaOutline, decodeLocationCode, regionOutline, type DecodedLocationCode, type LatLng } from '../../lib/location-code';
import { keepCodes } from '../keep-codes';
import { CLOSE_UP_ZOOM, CodeDrawing, boundsOf, createBaseMap } from '../map-kit';

const EXAMPLE = decodeLocationCode(EXAMPLE_LOCATION_CODE) as DecodedLocationCode;

type Part = 'region' | 'area' | 'row' | 'column' | 'spot';

/** A step's text: plain words, the words that name a part of the code, and the whole code. */
type Words = (string | { mark: string; part: Part } | { code: DecodedLocationCode })[];

type Step = {
  key: string;
  title: string;
  body: Words;
  /** Draws what the step shows from the start and moves the map to it. */
  show: (drawing: CodeDrawing, map: LeafletMap, still: boolean) => void;
  /**
   * The part of the step that moves, run once the map has landed. It calls `done` when the
   * drawing is complete and returns a function that stops it.
   */
  play?: (drawing: CodeDrawing, still: boolean, done: () => void) => () => void;
};

/** The map's attribution strip along the bottom edge, kept clear of the drawing and its notes. */
const ATTRIBUTION_HEIGHT = 24;

function fit(drawing: CodeDrawing, map: LeafletMap, corners: LatLng[], still: boolean, padding = 32) {
  const topLeft: [number, number] = [padding, padding];
  const bottomRight: [number, number] = [padding, padding + ATTRIBUTION_HEIGHT];
  const view = drawing.framing(corners, topLeft, bottomRight);
  // Steps that share a view leave the map still, so it does not pulse between them.
  if (drawing.isShowing(view)) return;
  drawing.fly(() => map.flyToBounds(boundsOf(corners), { paddingTopLeft: topLeft, paddingBottomRight: bottomRight, duration: 1.4, animate: !still }), view);
}

/** The area with its 5 m squares: every one faintly, every tenth line a little stronger. */
function areaWithSquares(drawing: CodeDrawing, label: boolean) {
  drawing.area(EXAMPLE, label);
  drawing.grid(EXAMPLE, 1, 0.14);
  drawing.grid(EXAMPLE, 10);
}

const EXAMPLE_CENTRE: LatLng = [EXAMPLE.latitude, EXAMPLE.longitude];

const country = [...regionOutline('BI'), ...regionOutline('RM'), ...regionOutline('AN')];

const STEPS: Step[] = [
  {
    key: 'grids',
    title: 'Three grids cover the country',
    body: [
      "Bioko, Río Muni and Annobón each get their own grid. The first two letters tell you which one you're on: ",
      { mark: 'BI', part: 'region' },
      ', ',
      { mark: 'RM', part: 'region' },
      ' or ',
      { mark: 'AN', part: 'region' },
      '.',
    ],
    show: (drawing, map, still) => {
      drawing.region('BI');
      drawing.region('RM');
      drawing.region('AN');
      fit(drawing, map, country, still, 16);
    },
  },
  {
    key: 'areas',
    title: 'Each grid is cut into 500\u00a0m areas',
    body: ['We cut the Bioko grid into squares 500\u00a0m wide, and each one gets its own ', { mark: 'four-letter name', part: 'area' }, '.'],
    show: (drawing, map, still) => {
      drawing.fly(() => map.flyTo(EXAMPLE_CENTRE, 14, { duration: 1.4, animate: !still }), { centre: EXAMPLE_CENTRE, zoom: 14 });
    },
    play: (drawing, still, done) =>
      drawing.cutAreas(EXAMPLE, 4, still, () => {
        drawing.area(EXAMPLE, false);
        drawing.areaNames(EXAMPLE, 1);
        done();
      }),
  },
  {
    key: 'area',
    title: 'Four letters name one area',
    body: [{ mark: EXAMPLE.area, part: 'area' }, " is this one. Inside it sit a hundred rows and a hundred columns of 5\u00a0m squares. That's 10,000 spots."],
    show: (drawing, map, still) => {
      areaWithSquares(drawing, true);
      fit(drawing, map, areaOutline(EXAMPLE), still);
    },
  },
  {
    key: 'row',
    title: 'Two digits count the row',
    body: [{ mark: EXAMPLE.spot.slice(0, 2), part: 'row' }, " is the row. Count up from the south edge of the area, starting at 00, and it's the 69th."],
    show: (drawing, map, still) => {
      areaWithSquares(drawing, false);
      fit(drawing, map, areaOutline(EXAMPLE), still);
    },
    play: (drawing, still, done) => drawing.countBand(EXAMPLE, 'row', still, done),
  },
  {
    key: 'column',
    title: 'Two digits count the column',
    body: [{ mark: EXAMPLE.spot.slice(2), part: 'column' }, " is the column. Count across from the west edge, again from 00, and it's the 48th."],
    show: (drawing, map, still) => {
      areaWithSquares(drawing, false);
      drawing.band(EXAMPLE, 'row', false);
      fit(drawing, map, areaOutline(EXAMPLE), still);
    },
    play: (drawing, still, done) => drawing.countBand(EXAMPLE, 'column', still, done),
  },
  {
    key: 'spot',
    title: 'Where they cross is the spot',
    body: ['Where row 68 meets column 47 you get one square, 5\u00a0m on each side. ', { code: EXAMPLE }, ' names that square and nothing else.'],
    show: (drawing, map, still) => {
      drawing.grid(EXAMPLE, 1);
      drawing.band(EXAMPLE, 'row', false);
      drawing.band(EXAMPLE, 'column', false);
      drawing.spot(EXAMPLE);
      drawing.fly(() => map.flyTo(EXAMPLE_CENTRE, CLOSE_UP_ZOOM, { duration: 1.6, animate: !still }), { centre: EXAMPLE_CENTRE, zoom: CLOSE_UP_ZOOM });
    },
  },
];

function Mark({ part, children }: { part: Part; children: ReactNode }) {
  return <strong className={`story-mark story-mark-${part}`}>{children}</strong>;
}

function StepWords({ words }: { words: Words }) {
  return <>{words.map((word, index) => {
    if (typeof word === 'string') return word;
    if ('mark' in word) {
      return (
        <Mark key={index} part={word.part}>
          {word.mark}
        </Mark>
      );
    }
    // A break at the code's hyphens misreads it, so it stays on one line.
    return (
      <span key={index} className="code-nowrap">
        <Mark part="region">{word.code.region}</Mark>-<Mark part="area">{word.code.area}</Mark>-<Mark part="spot">{word.code.spot}</Mark>
      </span>
    );
  })}</>;
}

/**
 * How a code is read, told on a map that stays in view while the steps scroll past: the three
 * national grids, the 500 m areas and their names, the row and column the digits count, and the
 * square where they cross. Each step draws its own part of the code on the map, and the step's
 * key words take that part's colour once the drawing is complete.
 */
export function CodeStory() {
  const mapElement = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const parts = useRef<{ map: LeafletMap; drawing: CodeDrawing } | null>(null);
  // The step being read, and the step whose drawing the map has finished.
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(-1);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import('leaflet');
      if (cancelled || !mapElement.current || parts.current) return;
      const map = createBaseMap(L, mapElement.current, { interactive: false });
      parts.current = { map, drawing: new CodeDrawing(L, map) };
      setReady(true);
    })();
    return () => {
      cancelled = true;
      parts.current?.map.remove();
      parts.current = null;
    };
  }, []);

  // A step is read once its text reaches the reading line, from above or below; between two texts
  // the last one read stays. On wide screens the line is the middle of the window; on narrow ones
  // the map is pinned over the top, so the line sits in the open space below it.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1024px)');
    let frame = 0;
    const pick = () => {
      frame = 0;
      const height = window.innerHeight;
      const [from, to] = wide.matches ? [0.45, 0.55] : [0.62, 0.68];
      const texts = stepRefs.current.map((item) => {
        const first = item?.firstElementChild;
        const last = item?.lastElementChild;
        return first && last ? { top: first.getBoundingClientRect().top, bottom: last.getBoundingClientRect().bottom } : null;
      });
      const reached = texts.findIndex((text) => text !== null && text.bottom > height * from && text.top < height * to);
      setActive((current) => {
        if (reached >= 0) return reached;
        const own = texts[current];
        if (own && own.bottom > 0 && own.top < height) return current;
        // After a jump the step last read can be off screen; the text nearest the line takes over.
        const line = (height * (from + to)) / 2;
        let nearest = current;
        let gap = Infinity;
        texts.forEach((text, index) => {
          const distance = text ? Math.abs((text.top + text.bottom) / 2 - line) : Infinity;
          if (distance < gap) {
            gap = distance;
            nearest = index;
          }
        });
        return nearest;
      });
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(pick);
    };
    pick();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    wide.addEventListener('change', schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      wide.removeEventListener('change', schedule);
    };
  }, []);

  useEffect(() => {
    const current = parts.current;
    if (!ready || !current) return;
    const { map, drawing } = current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = STEPS[active];
    let stop: (() => void) | undefined;
    // Once the map has landed the step's moving part plays; when it is complete the notes find
    // their places and the step's words take their colour.
    const land = () => {
      const finish = () => {
        drawing.arrangeNotes();
        setShown(active);
      };
      if (step.play) stop = step.play(drawing, still, finish);
      else finish();
    };
    // A quick scroll passes several steps in a moment; the map follows the step the reader stops
    // on instead of starting a flight for each one.
    const timer = window.setTimeout(() => {
      let moved = false;
      const started = () => {
        moved = true;
      };
      map.once('movestart', started);
      map.once('moveend', land);
      drawing.clear();
      step.show(drawing, map, still);
      map.off('movestart', started);
      // A step that keeps the view plays at once; one that moves plays on landing.
      if (!moved) {
        map.off('moveend', land);
        land();
      }
    }, still ? 0 : 160);
    return () => {
      window.clearTimeout(timer);
      map.off('moveend', land);
      stop?.();
    };
  }, [active, ready]);

  return (
    <section className="code-story" aria-labelledby="code-story-title">
      <div className="code-story-head">
        <h2 id="code-story-title">How a code is read</h2>
        <p>{keepCodes("Read a code from left to right and each part narrows the place down. Let's follow BI-CNZA-6847 from the whole country to one square.")}</p>
      </div>
      <div className="code-story-body">
        <div className="code-story-map-frame">
          <div className="code-story-map" ref={mapElement} role="img" aria-label={`Map: ${STEPS[active].title}`} />
          <p className="code-story-code" aria-hidden="true">
            <span className={`code-part-region${shown === 0 ? ' is-lit' : ''}`}>BI</span>
            <span className="code-part-dash">-</span>
            <span className={`code-part-area${shown === 1 || shown === 2 ? ' is-lit' : ''}`}>CNZA</span>
            <span className="code-part-dash">-</span>
            <span className="code-part-spot">
              <span className={shown === 3 ? 'code-part-row is-lit' : shown === 5 ? 'is-lit' : undefined}>68</span>
              <span className={shown === 4 ? 'code-part-column is-lit' : shown === 5 ? 'is-lit' : undefined}>47</span>
            </span>
          </p>
        </div>
        <ol className="code-story-steps">
          {STEPS.map((step, index) => (
            <li
              key={step.key}
              ref={(element) => {
                stepRefs.current[index] = element;
              }}
              aria-current={index === active ? 'step' : undefined}
              className={index === shown ? 'is-shown' : undefined}
            >
              <h3>{step.title}</h3>
              <p>
                <StepWords words={step.body} />
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
