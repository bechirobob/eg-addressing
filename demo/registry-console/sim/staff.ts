// Simulated staff. Names are combined from common given names and surnames across Equatorial
// Guinea; any match with a real person is a coincidence. Surnames tied to public office are left out.

import type { Rng } from "./random.ts";

const GIVEN = [
  "María", "José", "Juan", "Teresa", "Pedro", "Francisca", "Carmen", "Antonio", "Pilar", "Santiago",
  "Rosa", "Miguel", "Ana", "Lucía", "Fernando", "Isabel", "Ramón", "Mercedes", "Ángel", "Victoria",
  "Pablo", "Dolores", "Esteban", "Clara", "Agustín", "Trinidad", "Celestino", "Milagrosa", "Gaspar", "Leoncio",
  "Eulalia", "Plácido", "Remedios", "Bienvenido", "Consuelo", "Cristóbal", "Inés", "Marcelino", "Natividad", "Florentino",
];

const FAMILY = [
  "Ndong", "Nsue", "Esono", "Mba", "Ondo", "Abeso", "Edu", "Bacale", "Ela", "Oyono",
  "Mbomio", "Asumu", "Eworo", "Bolekia", "Sipi", "Rope", "Riloha", "Bueriberi", "Sohora", "Avomo",
  "Nchama", "Engonga", "Obama", "Mitogo", "Akapo", "Bita", "Nze", "Owono", "Micha", "Bindang",
  "Epam", "Esimi", "Bokesa", "Elá", "Moto", "Biyogo", "Nkogo", "Eyang", "Bibang", "Mangué",
].filter((name) => name !== "Mangué");

export interface Staff {
  id: number;
  fullName: string;
  team: "registry" | "field-operations" | "gis-data" | "publication";
  accessRole: "admin" | "editor" | "viewer" | "agency_viewer";
  district: string | null;
}

/** Field agents per district; districts not listed get one. */
const AGENTS: Record<string, number> = {
  "BN-D-MALABO": 10,
  "BN-D-BANEY": 3,
  "BS-D-LUBA": 2,
  "LI-D-BATA": 8,
  "KN-D-EBIBEYIN": 2,
  "WN-D-MONGOMO": 2,
};

export function buildStaff(rng: Rng, districts: string[]): Staff[] {
  const used = new Set<string>();
  const name = () => {
    for (;;) {
      const candidate = `${rng.pick(GIVEN)} ${rng.pick(FAMILY)} ${rng.pick(FAMILY)}`;
      const [, a, b] = candidate.split(" ");
      if (a === b || used.has(candidate)) continue;
      used.add(candidate);
      return candidate;
    }
  };
  const staff: Staff[] = [];
  const add = (team: Staff["team"], accessRole: Staff["accessRole"], district: string | null) =>
    staff.push({ id: staff.length + 1, fullName: name(), team, accessRole, district });

  add("registry", "admin", "BN-D-MALABO");
  for (let i = 0; i < 5; i++) add("registry", "editor", "BN-D-MALABO");
  for (let i = 0; i < 3; i++) add("registry", "editor", "LI-D-BATA");
  add("registry", "editor", "KN-D-EBIBEYIN");
  add("registry", "editor", "WN-D-MONGOMO");
  for (let i = 0; i < 4; i++) add("gis-data", "editor", "BN-D-MALABO");
  for (let i = 0; i < 2; i++) add("gis-data", "editor", "LI-D-BATA");
  add("publication", "admin", "BN-D-MALABO");
  add("publication", "editor", "BN-D-MALABO");
  add("publication", "editor", "BN-D-MALABO");
  for (const district of districts) {
    const count = AGENTS[district] ?? 1;
    for (let i = 0; i < count; i++) add("field-operations", "editor", district);
  }
  return staff;
}
