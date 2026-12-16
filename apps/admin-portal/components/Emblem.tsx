import type { CSSProperties } from 'react';

// The national coat of arms. The six stars (the mainland and the five islands) are drawn over
// the base drawing so they can light up one after another; globals.css holds the motion.
const VIEW = '0 0 1277.3563 1526.5022';
const RATIO = 1277.3563 / 1526.5022;
const LAYER = 'translate(-1284.9891,193.95819)';
const STARS = [
  'M1499.7-12.3L1457.1 9L1454 56.5L1414.2 30.3L1371.5 51.4L1374.2 3.8L1334.6-22.6L1377.2-43.9L1380.4-91.5L1420.2-65.3L1462.9-86.3L1460.1-38.8z',
  'M1693.7-52.4L1647.5-40.8L1634 4.8L1600.9-29.4L1554.6-18.2L1567.7-64L1534.9-98.5L1581.1-110L1594.6-155.7L1627.7-121.5L1674-132.6L1660.8-86.9z',
  'M1895.1-67.9L1847.5-65.8L1825.3-23.7L1799.6-63.8L1752-62L1774-104.3L1748.6-144.7L1796.2-146.8L1818.5-188.9L1844.1-148.8L1891.7-150.5L1869.8-108.3z',
  'M1956.9-67.9L2004.5-65.8L2026.7-23.7L2052.4-63.8L2100-62L2078.1-104.3L2103.4-144.7L2055.8-146.8L2033.6-188.9L2007.9-148.8L1960.3-150.5L1982.2-108.3z',
  'M2158.4-52.4L2204.6-40.8L2218 4.8L2251.1-29.4L2297.4-18.2L2284.3-64L2317.2-98.5L2270.9-110L2257.5-155.7L2224.4-121.5L2178.1-132.6L2191.2-86.9z',
  'M2352.3-12.3L2394.9 9L2398 56.5L2437.8 30.3L2480.6 51.4L2477.8 3.8L2517.4-22.6L2474.8-43.9L2471.7-91.5L2431.9-65.3L2389.1-86.3L2391.9-38.8z',
];

export function Emblem({ height = 36 }: { height?: number }) {
  const width = Math.round(height * RATIO * 10) / 10;
  return (
    <span className="emblem" style={{ width, height }} aria-hidden="true">
      <img className="emblem-base" src="/brand/eg-coat-of-arms-base.svg" alt="" width={width} height={height} />
      <svg className="emblem-stars" viewBox={VIEW} focusable="false">
        <g transform={LAYER}>
          {STARS.map((d, i) => (
            <g key={d} className="emblem-star" style={{ '--star': i } as CSSProperties}>
              <path className="emblem-star-shape" d={d} fill="#ffff00" stroke="#000" strokeWidth={10} />
            </g>
          ))}
        </g>
      </svg>
    </span>
  );
}
