export interface TypeInfo { name: string; layer: number; sourceText: string; }
export interface Meta { types: Record<string, TypeInfo>; layers: string[]; links: Record<string, [string, string]>; }

export interface NodeRef { id: string; type: string; title: string; sub: string; }
/** s -> d, t = link type ("parent" = hierarchy), c = confidence (0 asserted, 1..100 inferred). */
export interface Link { s: string; d: string; t: string; c: number; }
/** Attribute -> values, e.g. role: ['Development', 'DevOps']. */
export type Attrs = Record<string, string[]>;
export interface GraphDump { nodes: NodeRef[]; edges: Link[]; attrs?: Record<string, Attrs>; }
/** A lateral (non-hierarchy) link seen from one end: dir 0 = this end is the source. */
export interface Lat { id: string; t: string; dir: 0 | 1; c: number; }

export interface PlexItem { id: string; t: string; c: number; }
export interface Plex {
  focus: string; parents: string[]; children: string[];
  groups: { label: string; items: PlexItem[] }[]; siblings: string[]; siblingTotal?: number;
}

export interface LinkedRef extends NodeRef { confidence: number; }
export interface Details {
  node: NodeRef; typeName: string; notes: string | null; sourceText: string;
  parents: NodeRef[]; children: NodeRef[];
  groups: { label: string; items: LinkedRef[] }[];
  insight: { text: string; warn: boolean } | null;
}

export interface Column { head: string; ids: string[]; }
export interface Around { columns: Column[]; links: Link[]; dist: Record<string, number>; hint: string; }
export interface RouteLink extends Link { u: string; v: string; label: string; }
export interface Route { none: boolean; columns: Column[]; links: RouteLink[]; steps: number; routes: number; hint: string; }

export type View = 'focus' | 'map' | '3d';
