import { PlaneGroupDto, TaskPlane, V5 } from './models';
import { GraphStore } from './store';

/*
 * Groupings of a layer plane (keep in step with mockup/index.html).
 *
 * A grouping gives each entity one or more paths of group keys: an entity id (the group is that entity,
 * e.g. a department or a product) or '=value' (an attribute value, e.g. a role). Longer paths nest boxes,
 * and an entity with several paths shows up in each of its groups. tree: true groups a layer by its own
 * hierarchy: an entity with children in the same layer becomes a box whose title is the entity.
 */
export interface Grouping {
  id: string;
  label: string;
  tree?: boolean;
  /** Label of the group of entities with no path. */
  none?: string;
  /** Sort order of groups: listed labels first, or 'alpha'; default is the biggest group first. */
  order?: string[] | 'alpha';
  /** Only these entity types take part. */
  only?: string[];
  paths?: (id: string) => string[][];
  /** The Jira tasks layer: the server groups the tasks (GET /api/tasks/plane). */
  tasks?: boolean;
}

export interface Group {
  key: string; ent: string | null; label: string;
  items: string[]; list: Group[]; kids: Map<string, Group>;
  all: Set<string>; n: number;
  /** Tasks only: every task of the box (items shows the first few), how many are left out, status counts below and of its own. */
  full?: string[]; more?: number; cats?: V5; icats?: V5;
  parts?: Part[]; w?: number; h?: number;
}
interface Part { items?: string[]; more?: number; cols?: number; box?: Group; w: number; h: number; x?: number; y?: number; }
/** "+N more" slot after a box's cells; an area: the cells of one box, drawn as a status bar when zoomed far out. */
export interface Slot { x: number; y: number; g: Group; }
export interface Area { x: number; y: number; w: number; h: number; g: Group; }
export interface Box { g: Group; x: number; y: number; w: number; h: number; d: number; }
export interface Cell { id: string; x: number; y: number; g: Group; }
export interface PlaneLayout {
  g: Grouping; root: Group; copies: Record<string, number>; groups: number; total: number;
  boxes: Box[]; cells: Cell[]; by: Record<string, Cell[]>; w: number; h: number;
  mores: Slot[]; areas: Area[];
  /** The task plane: the server's answer, with the tasks shown. */
  tp?: TaskPlane;
}

/** Cell and box sizes of the plane, in layout pixels (drawn at the plane's zoom). */
export const PC = { cw: 156, ch: 22, pad: 9, head: 26, gap: 10 };

const ROLE_ORDER = ['Development', 'Testing', 'Analysis', 'DevOps', 'DBA', 'Data', 'Support', 'Design', 'Documentation', 'Management'];
const STATUS_ORDER = ['Active', 'In progress', 'Planned', 'On hold', 'Done'];

/** The groupings of every layer, by layer index. */
export function groupingsFor(s: GraphStore): Grouping[][] {
  const N = (id: string) => s.nodes.get(id)!;
  const latOf = (id: string | null, t: string, dir?: 0 | 1) => id ? (s.lat.get(id) ?? []).filter(l => l.t === t && (dir === undefined || l.dir === dir)).map(l => l.id) : [];
  const upTo = (id: string, type: string): string | null => { let x: string | undefined = id; while (x && N(x).type !== type) x = s.par.get(x)?.[0]; return x ?? null; };
  const pathTo = (id: string, dropRoot: boolean) => { const c = [id]; let x = id; while (s.par.get(x)?.length) { x = s.par.get(x)![0]; c.unshift(x); } return dropRoot && c.length > 1 ? c.slice(1) : c; };
  const uniq = (a: (string | null)[]) => [...new Set(a.filter((x): x is string => !!x))];
  const asPaths = (a: (string | null)[]) => uniq(a).map(k => [k]);
  const nested = (a: string[]) => uniq(a).map(id => pathTo(id, false));
  const kidsDeep = (id: string, type: string) => { const out: string[] = [], st = [...(s.ch.get(id) ?? [])]; while (st.length) { const c = st.pop()!; if (N(c).type === type) out.push(c); st.push(...(s.ch.get(c) ?? [])); } return out; };
  const epicsOf = (id: string) => N(id).type === 'project' ? (s.ch.get(id) ?? []).filter(c => N(c).type === 'epic') : [id];
  const productsOf = (ids: string[]) => uniq(ids.map(c => upTo(c, 'product')));
  const withComps = (id: string) => N(id).type === 'product' ? [id, ...kidsDeep(id, 'component')] : [id];
  const at = (id: string, k: string) => s.attrs.get(id)?.[k] ?? [];
  const attrPaths = (k: string) => (id: string) => asPaths(at(id, k).map(v => '=' + v));
  const layers: Grouping[][] = [
    [{ id: 'tree', label: 'Structure', tree: true },
     { id: 'prod', label: 'Products supported', none: 'No products', paths: id => asPaths(productsOf([id, ...kidsDeep(id, 'employee')].flatMap(e => latOf(e, 'supports', 0)))) }],
    [{ id: 'org', label: 'Org structure', paths: id => (s.par.get(id) ?? []).map(p => pathTo(p, true)) },
     { id: 'role', label: 'Role / skill', order: ROLE_ORDER, paths: attrPaths('role') },
     { id: 'proj', label: 'Project', none: 'No project', paths: id => asPaths(latOf(id, 'works', 0).map(x => upTo(x, 'project'))) },
     { id: 'dom', label: 'Subject expertise', none: 'No subject area', paths: id => nested(latOf(id, 'knows', 0).filter(x => N(x).type === 'domain')) },
     { id: 'plat', label: 'Platform skills', none: 'No platform', paths: id => nested(latOf(id, 'knows', 0).filter(x => N(x).type === 'env')) },
     { id: 'loc', label: 'Location', paths: attrPaths('location') }],
    [{ id: 'tree', label: 'Project structure', tree: true },
     { id: 'status', label: 'Status', order: STATUS_ORDER, paths: attrPaths('status') },
     { id: 'client', label: 'Client', none: 'Internal', paths: id => asPaths(latOf(upTo(id, 'project'), 'client', 1)) },
     { id: 'prod', label: 'Product affected', none: 'No product', paths: id => asPaths([...productsOf(epicsOf(id).flatMap(e => latOf(e, 'changes', 0))), ...latOf(id, 'covers', 0)]) },
     { id: 'quarter', label: 'Quarter', order: 'alpha', none: 'No date', paths: id => asPaths(epicsOf(id).flatMap(e => at(e, 'quarter').map(v => '=' + v))) }],
    [{ id: 'tree', label: 'Product structure', tree: true },
     { id: 'plat', label: 'Platform', none: 'No platform', paths: id => nested(withComps(id).flatMap(c => latOf(c, 'runs', 0))) },
     { id: 'area', label: 'Subject area', none: 'No subject area', paths: id => nested(withComps(id).flatMap(c => latOf(c, 'area', 0))) },
     { id: 'stack', label: 'Tech stack', none: 'Not recorded', paths: id => asPaths(withComps(id).flatMap(c => at(c, 'stack').map(v => '=' + v))) },
     { id: 'client', label: 'Clients', only: ['product'], none: 'No clients', paths: id => asPaths(latOf(id, 'uses', 1)) }],
    [{ id: 'tree', label: 'Hierarchy', tree: true },
     { id: 'kind', label: 'Kind', paths: id => [['=' + s.typeName(N(id).type)]] },
     { id: 'prod', label: 'Used by product', none: 'Not used', paths: id => asPaths(productsOf([...latOf(id, 'area', 1), ...latOf(id, 'runs', 1)].filter(x => N(x).type === 'component'))) }],
    [{ id: 'ind', label: 'Industry', paths: attrPaths('industry') },
     { id: 'region', label: 'Region', paths: attrPaths('region') },
     { id: 'prod', label: 'Product used', none: 'None', paths: id => asPaths(latOf(id, 'uses', 0)) },
     { id: 'plat', label: 'Platform', none: 'Not recorded', paths: id => asPaths(latOf(id, 'runs', 0)) }],
  ];
  // the Jira tasks layer holds no entities; its groupings are worked out by the server
  layers.splice(s.meta()?.taskLayer ?? 3, 0, TASK_GROUPINGS);
  return layers;
}

export const TASK_GROUPINGS: Grouping[] = [
  { id: 'epic', label: 'Project → epic', tasks: true }, { id: 'status', label: 'Status', tasks: true },
  { id: 'people', label: 'People', tasks: true }, { id: 'comp', label: 'Component', tasks: true },
  { id: 'tech', label: 'Technology', tasks: true }, { id: 'sprint', label: 'Sprint', tasks: true }, { id: 'age', label: 'Age', tasks: true },
];

/** Groups the entities of one layer. */
export function groupLayer(s: GraphStore, l: number, g: Grouping) {
  const N = (id: string) => s.nodes.get(id)!;
  const mk = (key: string): Group => ({
    key, ent: key === '~' || key[0] === '=' ? null : key,
    label: key === '~' ? g.none ?? 'Other' : key[0] === '=' ? key.slice(1) : N(key).title,
    items: [], list: [], kids: new Map(), all: new Set(), n: 0,
  });
  const root = mk('='); root.label = s.layers()[l] ?? '';
  const at = (path: string[]) => path.reduce((x, k) => x.kids.get(k) ?? x.kids.set(k, mk(k)).get(k)!, root);
  const inL = (id: string) => s.layer(N(id).type) === l;
  const ids = [...s.nodes.values()].filter(n => inL(n.id) && (!g.only || g.only.includes(n.type))).map(n => n.id);
  if (g.tree) {
    const chains = (id: string): string[][] => { const ps = (s.par.get(id) ?? []).filter(inL); return ps.length ? ps.flatMap(p => chains(p).map(c => [...c, p])) : [[]]; };
    ids.forEach(id => { const box = (s.ch.get(id) ?? []).some(inL); chains(id).forEach(c => box ? at([...c, id]) : at(c).items.push(id)); });
  } else ids.forEach(id => { const ps = g.paths!(id); (ps.length ? ps : [['~']]).forEach(p => at(p).items.push(id)); });
  const tord = Object.keys(s.meta()?.types ?? {}), copies: Record<string, number> = {};
  const fin = (x: Group) => {
    x.items.sort((a, b) => tord.indexOf(N(a).type) - tord.indexOf(N(b).type) || N(a).title.localeCompare(N(b).title));
    x.items.forEach(id => copies[id] = (copies[id] ?? 0) + 1);
    x.list = [...x.kids.values()]; x.list.forEach(fin);
    x.all = new Set(x.items); x.list.forEach(k => k.all.forEach(i => x.all.add(i))); x.n = x.all.size;
    const o = g.order, oi = (k: Group) => { const i = Array.isArray(o) ? o.indexOf(k.label) : -1; return i < 0 ? 99 : i; };
    x.list.sort((a, b) => +(a.key === '~') - +(b.key === '~') || oi(a) - oi(b) || (g.tree || o ? 0 : b.n - a.n) || a.label.localeCompare(b.label, undefined, { numeric: true }));
  };
  fin(root);
  return { root, copies, groups: root.list.length, total: ids.length };
}

/* boxes packed in shelves; entities in a grid of name cells inside each box */
function pack(parts: Part[], aspect: number, keep = false) {
  const area = parts.reduce((a, p) => a + (p.w + PC.gap) * (p.h + PC.gap), 0);
  const tw = Math.max(...parts.map(p => p.w), Math.sqrt(area * aspect));
  // tallest first packs tightest; a board keeps its columns in order instead
  const ord = keep ? parts : [...parts].sort((a, b) => +!!b.items - +!!a.items || b.h - a.h);
  let x = 0, y = 0, rh = 0, w = 0;
  ord.forEach(p => { if (x > 0 && x + p.w > tw) { y += rh + PC.gap; x = 0; rh = 0; } p.x = x; p.y = y; x += p.w + PC.gap; rh = Math.max(rh, p.h); w = Math.max(w, x - PC.gap); });
  return { w, h: y + rh };
}
/** o.kid: aspect of nested boxes; o.cmax: most cell columns per box (a board keeps columns narrow); o.keep: keep box order. */
interface MOpts { kid: number; cmax: number; keep: boolean; }
function measure(x: Group, root: boolean, aspect: number, o: MOpts = { kid: 1.7, cmax: 99, keep: false }) {
  const parts: Part[] = [];
  const k = x.items.length + (x.more ? 1 : 0);
  if (k) {
    const cols = Math.max(1, Math.min(k, o.cmax, Math.round(Math.sqrt(k * PC.ch * 2.6 / PC.cw))));
    parts.push({ items: x.items, more: x.more, cols, w: cols * PC.cw, h: Math.ceil(k / cols) * PC.ch });
  }
  x.list.forEach(c => { measure(c, false, o.kid, o); parts.push({ box: c, w: c.w!, h: c.h! }); });
  const sz = parts.length ? pack(parts, aspect, o.keep) : { w: 0, h: 0 };
  x.parts = parts;
  if (root) { x.w = sz.w; x.h = sz.h; return; }   // the root has no title or frame
  x.w = Math.max(sz.w, Math.min(300, x.label.length * 7.6 + 64)) + 2 * PC.pad; x.h = sz.h + PC.head + PC.pad;
}
type Out = { boxes: Box[]; cells: Cell[]; by: Record<string, Cell[]>; mores: Slot[]; areas: Area[] };
function place(x: Group, ox: number, oy: number, root: boolean, d: number, out: Out) {
  if (!root) out.boxes.push({ g: x, x: ox, y: oy, w: x.w!, h: x.h!, d });
  const cx = ox + (root ? 0 : PC.pad), cy = oy + (root ? 0 : PC.head);
  x.parts!.forEach(p => {
    if (p.items) {
      const at = (i: number) => ({ x: cx + p.x! + (i % p.cols!) * PC.cw, y: cy + p.y! + Math.floor(i / p.cols!) * PC.ch });
      p.items.forEach((id, i) => { const c: Cell = { id, ...at(i), g: x }; out.cells.push(c); (out.by[id] ??= []).push(c); });
      if (p.more) out.mores.push({ ...at(p.items.length), g: x });
      out.areas.push({ x: cx + p.x!, y: cy + p.y!, w: p.w, h: p.h, g: x });
    } else place(p.box!, cx + p.x!, cy + p.y!, false, d + 1, out);
  });
}

/** Groups a layer and lays it out; aspect = width / height wanted for the whole plane. */
export function layoutPlane(s: GraphStore, l: number, g: Grouping, aspect: number): PlaneLayout {
  const gr = groupLayer(s, l, g);
  measure(gr.root, true, aspect);
  const out: Out = { boxes: [], cells: [], by: {}, mores: [], areas: [] };
  place(gr.root, 0, 0, true, 0, out);
  return { ...gr, ...out, g, w: gr.root.w!, h: gr.root.h! };
}

/** Lays out the task plane from the server's group tree. A status board puts its columns in one row, in order. */
export function layoutTaskPlane(tp: TaskPlane, label: string, g: Grouping, aspect: number): PlaneLayout {
  const copies: Record<string, number> = {};
  const conv = (d: PlaneGroupDto): Group => {
    d.full.forEach(k => copies[k] = (copies[k] ?? 0) + 1);
    const list = d.list.map(conv), all = new Set(d.full);
    list.forEach(c => c.all.forEach(i => all.add(i)));
    return { key: d.key, ent: d.ent, label: d.label, items: d.items, list, kids: new Map(), all, n: d.n, full: d.full, more: d.more, cats: d.cats, icats: d.icats };
  };
  const root = conv(tp.root); root.label = label;
  measure(root, true, tp.board ? 99 : aspect, tp.board ? { kid: .3, cmax: 2, keep: true } : undefined);
  const out: Out = { boxes: [], cells: [], by: {}, mores: [], areas: [] };
  place(root, 0, 0, true, 0, out);
  return { root, copies, groups: tp.groups, total: tp.total, ...out, g, w: root.w!, h: root.h!, tp };
}
