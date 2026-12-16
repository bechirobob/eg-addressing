// Runs in <head> before first paint (see app/layout.tsx): applies the stored sidebar choice, or the
// default for the screen width, so the page is laid out once. Kept apart from rail.ts, a client
// module, because the server layout imports it as a plain string.

export const RAIL_KEY = "console-rail";

export const RAIL_SCRIPT = `try{var s=localStorage.getItem("${RAIL_KEY}");var f=s?s==="folded":!matchMedia("(min-width: 80rem)").matches;document.documentElement.dataset.rail=f?"folded":"open"}catch(e){}`;
