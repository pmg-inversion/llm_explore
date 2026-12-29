import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Api } from './api';
import { Attrs, Lat, Link, Meta, NodeRef, View } from './models';

interface Saved { focus?: string; view?: View; adv?: boolean; mapMode?: 1 | 2; routeTarget?: string | null; legend?: boolean; plane?: number | null; groupBy?: Record<number, string>; }

const KEY = 'plexus';
const read = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };

/** Shared state: the whole graph (compact), what is selected, which view is open. */
@Injectable({ providedIn: 'root' })
export class GraphStore {
  private api = inject(Api);

  readonly meta = signal<Meta | null>(null);
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  /** Bumped whenever the graph is reloaded, so views can redraw. */
  readonly version = signal(0);

  readonly nodes = new Map<string, NodeRef>();
  edges: Link[] = [];
  readonly adj = new Map<string, Set<string>>();
  /** Hierarchy and lateral links per entity, and attributes (roles, status, industry...). */
  readonly par = new Map<string, string[]>();
  readonly ch = new Map<string, string[]>();
  readonly lat = new Map<string, Lat[]>();
  readonly attrs = new Map<string, Attrs>();
  private readonly pair = new Map<string, Link>();

  readonly focus = signal('');
  readonly view = signal<View>('focus');
  readonly adv = signal(false);
  readonly mapMode = signal<1 | 2>(2);
  readonly routeTarget = signal<string | null>(null);
  readonly history = signal<string[]>([]);
  readonly hint = signal('');
  readonly browse = signal<null | 'go' | 'route'>(null);
  readonly legendOpen = signal(true);
  /** 3D view: the layer brought forward as a plane (null = the stack), and the grouping chosen per layer. */
  readonly plane = signal<number | null>(null);
  readonly groupBy = signal<Record<number, string>>({});

  readonly routeActive = computed(() => this.view() === 'map' && !!this.routeTarget() && this.routeTarget() !== this.focus());
  readonly focusNode = computed(() => (this.version(), this.nodes.get(this.focus())));

  constructor() {
    effect(() => {
      if (!this.ready()) return;   // never overwrite the saved state before it has been read back
      const v: Saved = { focus: this.focus(), view: this.view(), adv: this.adv(), mapMode: this.mapMode(), routeTarget: this.routeTarget(), legend: this.legendOpen(), plane: this.plane(), groupBy: this.groupBy() };
      try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage may be unavailable */ }
    });
  }

  async load() {
    try {
      const [meta, g] = await Promise.all([this.api.meta(), this.api.graph()]);
      this.meta.set(meta);
      this.nodes.clear(); this.adj.clear(); this.pair.clear(); this.par.clear(); this.ch.clear(); this.lat.clear(); this.attrs.clear();
      g.nodes.forEach(n => { this.nodes.set(n.id, n); this.adj.set(n.id, new Set()); this.par.set(n.id, []); this.ch.set(n.id, []); this.lat.set(n.id, []); });
      Object.entries(g.attrs ?? {}).forEach(([id, a]) => this.nodes.has(id) && this.attrs.set(id, a));
      this.edges = g.edges.filter(e => this.nodes.has(e.s) && this.nodes.has(e.d));
      this.edges.forEach(e => {
        this.adj.get(e.s)!.add(e.d); this.adj.get(e.d)!.add(e.s);
        if (e.t === 'parent') { this.ch.get(e.s)!.push(e.d); this.par.get(e.d)!.push(e.s); }
        else { this.lat.get(e.s)!.push({ id: e.d, t: e.t, dir: 0, c: e.c }); this.lat.get(e.d)!.push({ id: e.s, t: e.t, dir: 1, c: e.c }); }
        if (!this.pair.has(e.s + '|' + e.d)) this.pair.set(e.s + '|' + e.d, e);
        if (!this.pair.has(e.d + '|' + e.s)) this.pair.set(e.d + '|' + e.s, e);
      });
      const s = read();
      const start = s.focus && this.nodes.has(s.focus) ? s.focus
        : this.nodes.has('ctar') ? 'ctar'
        : [...this.nodes.values()].find(n => n.type === 'component')?.id ?? g.nodes[0]?.id ?? '';
      this.focus.set(start);
      if (s.view === 'focus' || s.view === 'map' || s.view === '3d' || s.view === 'matrix') this.view.set(s.view);
      this.adv.set(!!s.adv);
      if (s.mapMode === 1 || s.mapMode === 2) this.mapMode.set(s.mapMode);
      if (s.routeTarget && this.nodes.has(s.routeTarget)) this.routeTarget.set(s.routeTarget);
      this.legendOpen.set(s.legend ?? window.innerWidth >= 860);   // folded by default on phones
      if (s.groupBy && typeof s.groupBy === 'object') this.groupBy.set(s.groupBy);
      if (Number.isInteger(s.plane) && s.plane! >= 0 && s.plane! < meta.layers.length) this.plane.set(s.plane!);
      this.version.update(v => v + 1);
      this.ready.set(true);
    } catch (e) {
      this.error.set('Could not reach the Plexus API. Is the backend running?');
      console.error(e);
    }
  }

  go(id: string, push = true) {
    if (!this.nodes.has(id) || id === this.focus()) return;
    if (push) this.history.update(h => [...h, this.focus()].slice(-40));
    if (this.routeTarget() === id) this.routeTarget.set(null);
    this.focus.set(id);
  }

  back() {
    const h = this.history();
    if (!h.length) return;
    this.history.set(h.slice(0, -1));
    this.focus.set(h[h.length - 1]);
  }

  title(id: string) { return this.nodes.get(id)?.title ?? id; }
  typeName(t: string) { return this.meta()?.types[t]?.name ?? t; }
  layer(t: string) { return this.meta()?.types[t]?.layer ?? 0; }
  layers() { return this.meta()?.layers ?? []; }

  /** How u is linked to v, read from u. */
  rel(u: string, v: string) {
    const e = this.pair.get(u + '|' + v);
    if (!e) return '';
    if (e.t === 'parent') return e.s === u ? 'contains' : 'part of';
    const l = this.meta()?.links[e.t];
    return (l ? l[e.s === u ? 0 : 1] : e.t).toLowerCase();
  }

  edge(u: string, v: string) { return this.pair.get(u + '|' + v); }
}
