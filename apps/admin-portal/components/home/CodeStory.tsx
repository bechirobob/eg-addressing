'use client';

import type { Map as LeafletMap } from 'leaflet';
import { useEffect, useRef, useState } from 'react';

import { EXAMPLE_LOCATION_CODE, areaOutline, decodeLocationCode, regionOutline, type DecodedLocationCode, type LatLng } from '../../lib/location-code';
import { keepCodes } from '../keep-codes';
import { CLOSE_UP_ZOOM, CodeDrawing, boundsOf, createBaseMap } from '../map-kit';

const EXAMPLE = decodeLocationCode(EXAMPLE_LOCATION_CODE) as DecodedLocationCode;

type Step = {
  key: string;
  title: string;
  body: string;
  /** Draws the step on the map and moves the map to it. */
  show: (drawing: CodeDrawing, map: LeafletMap, still: boolean) => void;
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

const EXAMPLE_CENTRE: LatLng = [EXAMPLE.latitude, EXAMPLE.longitude];

const country = [...regionOutline('BI'), ...regionOutline('RM'), ...regionOutline('AN')];

const STEPS: Step[] = [
  {
    key: 'grids',
    title: 'Three grids cover the country',
    body: 'Bioko, Río Muni and Annobón each have their own grid. The first two letters of a code say which one: BI, RM or AN.',
    show: (drawing, map, still) => {
      drawing.region('BI');
      drawing.region('RM');
      drawing.region('AN');
      fit(drawing, map, country, still, 16);
    },
  },
  {
    key: 'areas',
    title: 'Each grid is cut into 500 m areas',
    body: 'The Bioko grid is cut into squares 500 m wide. Each one has its own four-letter name.',
    show: (drawing, map, still) => {
      drawing.areas(EXAMPLE, 4);
      drawing.area(EXAMPLE);
      drawing.fly(() => map.flyTo(EXAMPLE_CENTRE, 14, { duration: 1.4, animate: !still }), { centre: EXAMPLE_CENTRE, zoom: 14 });
    },
  },
  {
    key: 'area',
    title: 'Four letters name one area',
    body: 'CNZA is this square. Inside it, a hundred rows and a hundred columns of 5 m squares, 10,000 in all.',
    show: (drawing, map, still) => {
      drawing.area(EXAMPLE);
      drawing.grid(EXAMPLE, 10);
      fit(drawing, map, areaOutline(EXAMPLE), still);
    },
  },
  {
    key: 'row',
    title: 'Two digits count the row',
    body: '68: the 69th row of squares counting from the south edge of the area, starting at 00.',
    show: (drawing, map, still) => {
      drawing.area(EXAMPLE, false);
      drawing.grid(EXAMPLE, 10);
      drawing.band(EXAMPLE, 'row');
      fit(drawing, map, areaOutline(EXAMPLE), still);
    },
  },
  {
    key: 'column',
    title: 'Two digits count the column',
    body: '47: the 48th column counting from the west edge, again starting at 00.',
    show: (drawing, map, still) => {
      drawing.area(EXAMPLE, false);
      drawing.grid(EXAMPLE, 10);
      drawing.band(EXAMPLE, 'row', false);
      drawing.band(EXAMPLE, 'column');
      fit(drawing, map, areaOutline(EXAMPLE), still);
    },
  },
  {
    key: 'spot',
    title: 'Where they cross is the spot',
    body: 'Row 68, column 47: one square, 5 m on each side. BI-CNZA-6847 names that square and no other.',
    show: (drawing, map, still) => {
      drawing.grid(EXAMPLE, 1);
      drawing.band(EXAMPLE, 'row', false);
      drawing.band(EXAMPLE, 'column', false);
      drawing.spot(EXAMPLE);
      drawing.fly(() => map.flyTo(EXAMPLE_CENTRE, CLOSE_UP_ZOOM, { duration: 1.6, animate: !still }), { centre: EXAMPLE_CENTRE, zoom: CLOSE_UP_ZOOM });
    },
  },
];

/**
 * How a code is read, told on a map that stays in view while the steps scroll past: the three
 * national grids, the 500 m areas, the row and column the digits count, and the square where
 * they cross. Each step draws its own annotations on the map.
 */
export function CodeStory() {
  const mapElement = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const parts = useRef<{ map: LeafletMap; drawing: CodeDrawing } | null>(null);
  const [active, setActive] = useState(0);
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

  // The step crossing the reading line is the one the map shows. On wide screens the line is the
  // middle of the window; on narrow ones the map is pinned over the top, so the line sits in the
  // open space below it.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1024px)');
    let observer: IntersectionObserver | null = null;
    const watch = () => {
      observer?.disconnect();
      const next = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
          }
        },
        { rootMargin: wide.matches ? '-45% 0px -45% 0px' : '-64% 0px -35% 0px' },
      );
      stepRefs.current.forEach((element) => element && next.observe(element));
      observer = next;
    };
    watch();
    wide.addEventListener('change', watch);
    return () => {
      wide.removeEventListener('change', watch);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    const current = parts.current;
    if (!ready || !current) return;
    const { map, drawing } = current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const arrange = () => drawing.arrangeNotes();
    // A quick scroll passes several steps in a moment; the map follows the step the reader stops
    // on instead of starting a flight for each one.
    const timer = window.setTimeout(() => {
      let moved = false;
      const started = () => {
        moved = true;
      };
      map.once('movestart', started);
      map.once('moveend', arrange);
      drawing.clear();
      STEPS[active].show(drawing, map, still);
      map.off('movestart', started);
      // A step that keeps the view places its notes at once; one that moves places them on landing.
      if (!moved) {
        map.off('moveend', arrange);
        arrange();
      }
    }, still ? 0 : 160);
    return () => {
      window.clearTimeout(timer);
      map.off('moveend', arrange);
    };
  }, [active, ready]);

  return (
    <section className="code-story" id="how-it-works" aria-labelledby="code-story-title">
      <div className="code-story-head">
        <h2 id="code-story-title">How a code is read</h2>
        <p>{keepCodes('Each part of a code narrows the place down, left to right. Follow BI-CNZA-6847 from the whole country to one square.')}</p>
      </div>
      <div className="code-story-body">
        <div className="code-story-map-frame">
          <div className="code-story-map" ref={mapElement} role="img" aria-label={`Map: ${STEPS[active].title}`} />
          <p className="code-story-code" aria-hidden="true">
            <span className={`code-part-region${active === 0 ? ' is-lit' : ''}`}>BI</span>
            <span className="code-part-dash">-</span>
            <span className={`code-part-area${active === 1 || active === 2 ? ' is-lit' : ''}`}>CNZA</span>
            <span className="code-part-dash">-</span>
            <span className="code-part-spot">
              <span className={active === 3 ? 'code-part-row is-lit' : active === 5 ? 'is-lit' : undefined}>68</span>
              <span className={active === 4 ? 'code-part-column is-lit' : active === 5 ? 'is-lit' : undefined}>47</span>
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
              data-step={index}
              className={index === active ? 'is-active' : undefined}
            >
              <h3>{step.title}</h3>
              <p>{keepCodes(step.body)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
