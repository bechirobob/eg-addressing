// The ordered tour: only the parts a first-time visitor needs, one stop per idea. `page` is a
// pathname, or "record" for the address record the tour opens from the first row of the addresses
// list. `target` is a `data-tour` value; null shows a centred card. A step whose target is not on
// screen at the current width is skipped. The words for each step live in src/i18n/tour.ts.

export type TourSection = "shell" | "overview" | "map" | "addresses" | "record" | "places" | "requests" | "field" | "review" | "corrections" | "releases" | "activity" | "system";

export interface TourStep {
  id: string;
  section: TourSection;
  page: string;
  target: string | null;
}

export const TOUR_STEPS = [
  { id: "intro", section: "shell", page: "/", target: null },
  // The sidebar shows from laptop width up and the tab bar below it, so each width gets one of these.
  { id: "nav", section: "shell", page: "/", target: "nav" },
  { id: "rail", section: "shell", page: "/", target: "rail" },
  { id: "tabs", section: "shell", page: "/", target: "tabs" },
  { id: "search", section: "shell", page: "/", target: "search" },

  { id: "overview-stats", section: "overview", page: "/", target: "stats" },
  { id: "overview-now", section: "overview", page: "/", target: "now" },
  { id: "overview-gauges", section: "overview", page: "/", target: "gauges" },
  { id: "overview-line", section: "overview", page: "/", target: "line" },
  { id: "overview-provinces", section: "overview", page: "/", target: "provinces" },
  { id: "overview-queues", section: "overview", page: "/", target: "queues" },

  { id: "map-canvas", section: "map", page: "/map", target: "map-canvas" },

  { id: "addresses-table", section: "addresses", page: "/addresses", target: "addresses-table" },
  { id: "record-head", section: "record", page: "record", target: "record-head" },
  { id: "record-story", section: "record", page: "record", target: "record-story" },

  { id: "requests-table", section: "requests", page: "/requests", target: "requests-table" },
  { id: "field-figures", section: "field", page: "/field", target: "field-figures" },
  { id: "review-queue", section: "review", page: "/review", target: "review-queue" },
  { id: "corrections-tabs", section: "corrections", page: "/corrections", target: "corrections-tabs" },
  { id: "releases-locked", section: "releases", page: "/releases", target: "releases-locked" },
  { id: "activity-table", section: "activity", page: "/activity", target: "activity-table" },
  { id: "finish", section: "shell", page: "/activity", target: null },
] as const satisfies readonly TourStep[];

export type TourStepId = (typeof TOUR_STEPS)[number]["id"];
