export interface TypeInfo { name: string; layer: number; sourceText: string; }
/** taskLayer: the layer of Jira tasks, which holds no entities. */
export interface Meta { types: Record<string, TypeInfo>; layers: string[]; links: Record<string, [string, string]>; taskLayer: number; }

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

export type View = 'focus' | 'map' | '3d' | 'matrix';

/* ---------- Jira tasks: counts by status are always [todo, prog, review, blocked, done] ---------- */
export type Cat = 'todo' | 'prog' | 'review' | 'blocked' | 'done';
export type V5 = [number, number, number, number, number];
/** a: assignee, t: tester, r: reporter. */
export type TRole = 'a' | 't' | 'r';
/** Days of closed tasks to include: 0 = open only, -1 = all. */
export type TWin = 0 | 30 | 90 | -1;
/** c: where the task is counted (its epic, or its project when it has none); dates are days ago. */
export interface TaskView {
  key: string; title: string; type: string; status: string; cat: Cat; prio: number;
  c: string | null; p: string | null; a: string | null; t: string | null; r: string | null; comps: string[];
  sprint: string | null; created: number; updated: number; resolved: number | null;
}
export interface TaskMeta { categories: { id: Cat; label: string }[]; statuses: Record<string, Cat>; total: number; windows: number[]; jiraUrl: string | null; }
/** r: a/t/r (a person, b a container), comp (a component), prod (a product), tot (a = b = the container). */
export interface RollupRow { a: string; b: string; r: 'a' | 't' | 'r' | 'comp' | 'prod' | 'tot'; v: V5; }
export interface Rollup { window: number; total: number; rows: RollupRow[]; }
export interface TaskPage { total: number; v: V5; page: number; size: number; items: TaskView[]; }
export interface TaskCount { id: string; n: number; open: number; }
export interface TaskSummary { id: string; total: number; v: V5; roles: { role: TRole; n: number; v: V5 }[]; people: TaskCount[]; epics: TaskCount[]; }
export interface PlaneGroupDto {
  key: string; ent: string | null; label: string; n: number; cats: V5; icats: V5;
  items: string[]; full: string[]; more: number; list: PlaneGroupDto[];
}
export interface TaskPlane {
  grouping: string; label: string; board: boolean; cap: number; total: number; groups: number;
  root: PlaneGroupDto; tasks: Record<string, TaskView>; matches: string[] | null;
}
/** What a task list asks for: an entity's tasks (in a role), a container's, or given keys. */
export interface TaskQuery { scope?: string; role?: TRole; container?: string; keys?: string[]; cat?: Cat | null; q?: string; window?: number; page?: number; size?: number; }
