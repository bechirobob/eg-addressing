import {
  Activity,
  ClipboardList,
  FilePenLine,
  LayoutDashboard,
  Map,
  MapPin,
  MapPinned,
  Newspaper,
  ScanSearch,
  Server,
  Smartphone,
  type LucideIcon,
} from "lucide-react";

export type NavKey = "overview" | "map" | "addresses" | "places" | "requests" | "field" | "review" | "corrections" | "releases" | "activity" | "system";
export type NavGroup = "overview" | "register" | "work" | "publication" | "system";

export interface NavItem {
  key: NavKey;
  href: string;
  icon: LucideIcon;
  group: NavGroup;
  /** Order in the phone tab bar; items without one live in the More sheet. */
  mobile?: number;
}

export const NAV_GROUPS: NavGroup[] = ["overview", "register", "work", "publication", "system"];

export const NAV: NavItem[] = [
  { key: "overview", href: "/", icon: LayoutDashboard, group: "overview", mobile: 1 },
  { key: "map", href: "/map", icon: Map, group: "overview", mobile: 2 },
  { key: "addresses", href: "/addresses", icon: MapPin, group: "register", mobile: 3 },
  { key: "places", href: "/places", icon: MapPinned, group: "register" },
  { key: "requests", href: "/requests", icon: ClipboardList, group: "work", mobile: 4 },
  { key: "field", href: "/field", icon: Smartphone, group: "work" },
  { key: "review", href: "/review", icon: ScanSearch, group: "work" },
  { key: "corrections", href: "/corrections", icon: FilePenLine, group: "work" },
  { key: "releases", href: "/releases", icon: Newspaper, group: "publication" },
  { key: "activity", href: "/activity", icon: Activity, group: "system" },
  { key: "system", href: "/system", icon: Server, group: "system" },
];
