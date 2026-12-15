'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';

import { REGION_NAMES, decodeLocationCode, type Region } from '../../lib/location-code';
import { ease } from '../../lib/motion';
import { createQrSvg } from '../../lib/qr';
import { useReducedMotion } from '../../lib/use-reduced-motion';
import { Emblem } from '../Emblem';

export type Place = { code: string; town: string; province: string; region: Region };

// Codes of real 5 m squares, encoded from each town's coordinates; the town and province of every
// square were checked against OpenStreetMap's reverse lookup.
export const PLACES: Place[] = [
  { code: 'BI-CPGY-5586', town: 'Malabo', province: 'Bioko Norte', region: 'BI' },
  { code: 'RM-PEVD-1357', town: 'Bata', province: 'Litoral', region: 'RM' },
  { code: 'RM-SJVJ-1181', town: 'Ebebiyín', province: 'Kié-Ntem', region: 'RM' },
  { code: 'RM-KSEG-2376', town: 'Mongomo', province: 'Wele-Nzas', region: 'RM' },
  { code: 'RM-HPGN-9398', town: 'Evinayong', province: 'Centro Sur', region: 'RM' },
  { code: 'AN-AHVV-5969', town: 'San Antonio de Palé', province: 'Annobón', region: 'AN' },
];

// One colour from the flag for each of the three grids, so a region reads the same on its button,
// on the map and on its towns.
export const REGION_COLOURS: Record<Region, string> = { BI: '#0073ce', RM: '#1f7a3e', AN: '#e32118' };

/** How the plate changes code: rolling on its own, or snapping to a town someone chose. */
export type PlateChange = 'turn' | 'pick';

/**
 * Text set in fixed slots. On a turn, a character that changes rolls down out of its slot and the
 * new one rolls in from above, left to right. On a pick, every changed character rises into place
 * at once. Characters that stay the same do not move.
 */
function RollingText({ text, className, delay, change }: { text: string; className: string; delay: number; change: PlateChange }) {
  const reduce = useReducedMotion();
  return (
    <span className={className}>
      {Array.from(text).map((char, index) => {
        const timing = reduce
          ? { duration: 0 }
          : change === 'pick'
            ? { duration: 0.32, ease: ease.expoOut }
            : { duration: 0.5, ease: ease.settle, delay: delay + index * 0.05 };
        const from = change === 'pick' ? '110%' : '-110%';
        return (
          <span key={index} className="plate-slot">
            <AnimatePresence initial={false} custom={from}>
              <motion.span
                key={char}
                custom={from}
                variants={{ enter: (start: string) => ({ y: start }), still: { y: '0%' }, leave: (start: string) => ({ y: start === '110%' ? '-110%' : '110%' }) }}
                initial="enter"
                animate="still"
                exit="leave"
                transition={timing}
              >
                {char === ' ' ? ' ' : char}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
}

function PlateFront({ place, shown, change }: { place: Place; shown: boolean; change: PlateChange }) {
  const reduce = useReducedMotion();
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const qr = useMemo(() => (origin ? createQrSvg(`${origin}/issue?code=${place.code}`, { margin: 1, title: `Public check for ${place.code}` }) : ''), [origin, place.code]);
  const head = place.code.slice(0, 8);
  const spot = place.code.slice(8);
  return (
    <div className="plate-face plate-front">
      <div className="plate-head">
        <Emblem height={56} />
        <span className="plate-flag">
          <img src="/brand/eg-coat-of-arms-base.svg" alt="" />
        </span>
      </div>
      <p className="plate-country" lang="es">
        República de Guinea Ecuatorial
      </p>
      <span className="plate-rule" />
      <p className="plate-code">
        <RollingText className="plate-code-head" text={shown ? head : ' '.repeat(head.length)} delay={0.35} change={change} />
        <RollingText className="plate-code-spot" text={shown ? spot : ' '.repeat(spot.length)} delay={0.6} change={change} />
      </p>
      <span className="plate-rule" />
      <div className="plate-foot">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={place.town} className="plate-place" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.2 }}>
            <b>{place.town}</b>
            <span>{place.province}</span>
          </motion.p>
        </AnimatePresence>
        <span className="plate-qr">
          <span className="plate-qr-code" dangerouslySetInnerHTML={{ __html: qr }} />
          <span lang="es">Verificación</span>
        </span>
      </div>
      <span className="plate-screw plate-screw-left" />
      <span className="plate-screw plate-screw-right" />
    </div>
  );
}

/** The back of the plate: the same code read part by part. */
function PlateBack({ place }: { place: Place }) {
  const decoded = decodeLocationCode(place.code);
  if (!decoded) return null;
  const rows = [
    { part: decoded.region, meaning: `The ${REGION_NAMES[decoded.region]} grid, one of the country's three` },
    { part: decoded.area, meaning: 'One 500 m area of that grid' },
    { part: decoded.spot.slice(0, 2), meaning: 'The row of 5 m squares, counted from the south edge of the area' },
    { part: decoded.spot.slice(2), meaning: 'The column, counted from the west edge' },
  ];
  return (
    <div className="plate-face plate-back">
      <p className="plate-back-title">{place.code}</p>
      <dl className="plate-back-parts">
        {rows.map((row) => (
          <div key={row.part + row.meaning}>
            <dt>{row.part}</dt>
            <dd>{row.meaning}</dd>
          </div>
        ))}
      </dl>
      <p className="plate-back-place">
        One 5 m square in {place.town}, {place.province}.
      </p>
      <span className="plate-screw plate-screw-left" />
      <span className="plate-screw plate-screw-right" />
    </div>
  );
}

/**
 * The plate an approved address can carry. It wipes in the first time it is seen, with the code
 * rolling into its slots. Pressing it turns it over to show how the code reads; a pick from the
 * town buttons stamps it and snaps the code into place.
 */
export function AddressPlate({
  place,
  ready,
  change,
  stamp,
  flipped,
  onFlip,
}: {
  place: Place;
  ready: boolean;
  change: PlateChange;
  stamp: number;
  flipped: boolean;
  onFlip: () => void;
}) {
  const reduce = useReducedMotion();
  const shown = ready || reduce;
  return (
    <motion.button
      type="button"
      className="address-plate"
      aria-pressed={flipped}
      aria-label={`Address plate for ${place.code}, ${place.town}, ${place.province}. ${flipped ? 'Turn back to the front' : 'Turn over to see how the code reads'}`}
      onClick={onFlip}
      initial={reduce ? false : { clipPath: 'inset(0 100% 0 0)' }}
      animate={shown ? { clipPath: 'inset(0 0% 0 0)' } : undefined}
      transition={{ duration: 0.8, ease: ease.wipe }}
    >
      <motion.span
        key={stamp}
        className="plate-card"
        initial={reduce || stamp === 0 ? false : { scale: 0.95 }}
        animate={{ scale: 1, rotateY: flipped ? 180 : 0 }}
        transition={{ scale: { type: 'spring', stiffness: 520, damping: 18 }, rotateY: reduce ? { duration: 0 } : { duration: 0.7, ease: ease.settle } }}
      >
        <PlateFront place={place} shown={shown} change={change} />
        <PlateBack place={place} />
      </motion.span>
    </motion.button>
  );
}
