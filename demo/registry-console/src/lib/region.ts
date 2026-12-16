// The region a location code belongs to, read from its first part ({AN|BI|RM}-XXXX-0000). The names
// are proper nouns and read the same in English and Spanish.
const REGIONS: Record<string, string> = { RM: "Río Muni", BI: "Bioko", AN: "Annobón" };

export function regionOf(code: string | null | undefined): string | null {
  if (!code) return null;
  return REGIONS[code.slice(0, 2)] ?? null;
}
