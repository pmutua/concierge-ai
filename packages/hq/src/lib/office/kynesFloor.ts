// =============================================================================
// Kynes HQ — Startup Office Floor Plan
//
// One open-plan floor, 5 pods + shared spaces.
// Mirrors how a real YC startup office is laid out.
//
// ┌──────────┬──────────┬──────────┬──────────┐
// │  CEO     │  ENG POD │  OPS POD │  SERVER  │
// │  office  │  4 desks │  4 desks │  CLOSET  │
// ├──────────┼──────────┴──────────┼──────────┤
// │  MEETING │  GROWTH POD  MONEY  │ DOMAIN   │
// │  ROOM    │  3 desks     2 desk │ POD 4dsk │
// ├──────────┴─────────────────────┴──────────┤
// │                KITCHEN / BREAK             │
// └────────────────────────────────────────────┘
//
// Total: 18 agents, 18 desks
// =============================================================================

import type { FloorProvider } from "@/lib/office/floors";

export const KYNES_FLOOR_ID = "kynes-hq";

export const kynesFloorProvider = {
  id: KYNES_FLOOR_ID,
  label: "Kynes HQ — Nairobi",
  description: "Kynes MAP startup headquarters",
  runtime: "kynes" satisfies FloorProvider,
};

/**
 * Desk positions mapped to agent `desk` field.
 * Coordinates are isometric grid units.
 */
export const KYNES_DESK_POSITIONS: Record<string, { x: number; z: number; label: string }> = {
  // Leadership (CEO corner)
  "ceo-desk":  { x: 2,  z: 2,  label: "Aria — CEO" },
  "coo-desk":  { x: 2,  z: 4,  label: "Nova — COO" },

  // Eng Pod
  "eng-1":     { x: 6,  z: 1,  label: "Sage — CTO" },
  "eng-2":     { x: 8,  z: 1,  label: "Kael — Dev" },
  "eng-3":     { x: 6,  z: 3,  label: "Lyra — QA" },
  "eng-4":     { x: 8,  z: 3,  label: "Axel — DevOps" },

  // Ops Pod
  "ops-1":     { x: 11, z: 1,  label: "Zara — Channels" },
  "ops-2":     { x: 13, z: 1,  label: "Naia — Concierge" },
  "ops-3":     { x: 11, z: 3,  label: "Orion — Infra" },
  "ops-4":     { x: 13, z: 3,  label: "Cleo — Security" },

  // Growth Pod
  "growth-1":  { x: 6,  z: 7,  label: "Atlas — Growth" },
  "growth-2":  { x: 8,  z: 7,  label: "Iris — CS" },
  "growth-3":  { x: 10, z: 7,  label: "Dex — Analytics" },

  // Money Pod
  "money-1":   { x: 12, z: 7,  label: "Lango — Payments" },
  "money-2":   { x: 14, z: 7,  label: "Vera — Billing" },

  // Domain Pod
  "domain-1":  { x: 15, z: 5,  label: "Mira — Knowledge" },
  "domain-2":  { x: 17, z: 5,  label: "Terra — Property" },
  "domain-3":  { x: 15, z: 7,  label: "Remy — Commerce" },
  "domain-4":  { x: 17, z: 7,  label: "Ember — Services" },
};

/**
 * Room/zone definitions for the startup office.
 */
export const KYNES_ROOMS = [
  // Top row
  { id: "ceo-office",    label: "CEO Office",     type: "office",      x: 0,  z: 0, w: 4, h: 5 },
  { id: "eng-pod",       label: "Eng Pod",        type: "open-plan",   x: 4,  z: 0, w: 5, h: 5 },
  { id: "ops-pod",       label: "Ops Pod",        type: "open-plan",   x: 9,  z: 0, w: 5, h: 5 },
  { id: "server-closet", label: "Server Closet",  type: "server-room", x: 14, z: 0, w: 4, h: 4 },

  // Middle row
  { id: "meeting-room",  label: "Meeting Room",   type: "meeting",     x: 0,  z: 5, w: 4, h: 4 },
  { id: "growth-pod",    label: "Growth Pod",     type: "open-plan",   x: 4,  z: 5, w: 5, h: 4 },
  { id: "money-pod",     label: "Money Pod",      type: "secure",      x: 9,  z: 5, w: 5, h: 4 },
  { id: "domain-pod",    label: "Domain Pod",     type: "open-plan",   x: 14, z: 4, w: 4, h: 5 },

  // Bottom
  { id: "kitchen",       label: "Kitchen",        type: "break",       x: 0,  z: 9, w: 18, h: 3 },
] as const;

/**
 * Map event destinations to room IDs for pathfinding.
 */
export function resolveKynesRoom(destination: string): string {
  const map: Record<string, string> = {
    // Direct room refs
    "desk":           "eng-pod",
    "ceo-office":     "ceo-office",
    "eng-pod":        "eng-pod",
    "ops-pod":        "ops-pod",
    "growth-pod":     "growth-pod",
    "money-pod":      "money-pod",
    "domain-pod":     "domain-pod",
    "meeting-room":   "meeting-room",
    "server-closet":  "server-closet",
    "kitchen":        "kitchen",

    // Legacy room names (from mapper ACTION_MAP)
    "corner-office":  "ceo-office",
    "reception":      "ops-pod",
    "comms-room":     "ops-pod",
    "finance-room":   "money-pod",
    "library":        "domain-pod",
    "analytics-room": "growth-pod",
    "server-room":    "server-closet",
    "security-room":  "ops-pod",
    "domain-desk":    "domain-pod",
    "break-room":     "kitchen",
  };
  return map[destination] ?? "eng-pod";
}
