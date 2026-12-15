// Easing curves shared by the homepage motion, matching the census site.
export const ease = {
  settle: [0.22, 1, 0.36, 1],
  expoOut: [0.16, 1, 0.3, 1],
  // power3.inOut, the company film's easing for wipes.
  wipe: [0.65, 0, 0.35, 1],
} as const;
