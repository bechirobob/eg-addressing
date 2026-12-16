// Motion tokens. Springs carry a small, deliberate overshoot; nothing wobbles.
export const spring = {
  ui: { type: "spring", stiffness: 400, damping: 32 },
  panel: { type: "spring", duration: 0.5, bounce: 0.15 },
  sheet: { type: "spring", stiffness: 260, damping: 28 },
  // Side drawer: arrives quickly and settles without a bounce at the screen edge.
  drawer: { type: "spring", stiffness: 420, damping: 42 },
  pop: { type: "spring", duration: 0.45, bounce: 0.38 },
  success: { type: "spring", duration: 0.55, bounce: 0.3 },
  digit: { type: "spring", stiffness: 150, damping: 14 },
} as const;

export const ease = {
  outSoft: [0.33, 1, 0.68, 1],
  settle: [0.22, 1, 0.36, 1],
  expoOut: [0.16, 1, 0.3, 1],
  exit: [0.4, 0, 1, 1],
  /** power3.inOut, the company film's easing for wipes. */
  wipe: [0.65, 0, 0.35, 1],
} as const;

export const press = { button: 0.97, card: 0.985, icon: 0.92 } as const;

/**
 * Micro-interaction timings taken from transitions.dev recipes (toast open/close, icon swap,
 * text states swap, number subtle change, error state shake, success check).
 */
export const micro = {
  toastIn: { duration: 0.35, ease: ease.settle },
  toastOut: { duration: 0.25, ease: ease.settle },
  toastDistance: 16,
  iconSwap: { duration: 0.25, ease: "easeInOut" },
  textSwap: { duration: 0.15, ease: "easeInOut" },
  number: { duration: 0.455, ease: ease.settle },
  shake: { duration: 0.28, times: [0, 0.2857, 0.5714, 0.7857, 1], ease: ease.settle },
  check: { duration: 0.5, ease: ease.settle },
  checkBob: [0.34, 1.35, 0.64, 1],
} as const;

