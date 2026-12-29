import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Api } from './api';
import { Cat, Rollup, TRole, TWin, TaskMeta, TaskQuery, V5 } from './models';
import { GraphStore } from './store';

/*
 * Jira tasks on the client (keep in step with mockup/index.html). Tasks are not entities: the server counts
 * them onto the links between entities (person and epic, epic and component...), and only task lists or the
 * zoomed-in task plane show them one by one.
 */
export const CATS: Cat[] = ['todo', 'prog', 'review', 'blocked', 'done'];
export const CATN: Record<Cat, string> = { todo: 'To do', prog: 'In progress', review: 'Review / test', blocked: 'Blocked', done: 'Done' };
export const ROLE: Record<TRole, string> = { a: 'assignee', t: 'tester', r: 'reporter' };
export const WIN: Record<string, string> = { '0': 'open only', '30': 'open + closed in 30 days', '90': 'open + closed in 90 days', '-1': 'all tasks' };
export const PRIO = ['', 'highest', 'high', 'medium', 'low'];

export const vsum = (v: V5) => v[0] + v[1] + v[2] + v[3] + v[4];
export const vopen = (v: V5) => v[0] + v[1] + v[2] + v[3];
export const scntTxt = (v: V5) => CATS.map((c, i) => v[i] ? `${v[i]} ${CATN[c].toLowerCase()}` : '').filter(Boolean).join(' · ') || 'no tasks';
export const ago = (d: number) => d === 0 ? 'today' : d === 1 ? 'yesterday' : d < 60 ? d + ' days ago' : Math.round(d / 30) + ' months ago';
const z = (): V5 => [0, 0, 0, 0, 0];
const addV = (o: V5, v: V5) => { for (let i = 0; i < 5; i++) o[i] += v[i]; return o; };

type M2 = Map<string, Map<string, V5>>;
/** The rollup as lookups. R: person -> container; byC: container -> person; comp, prod: -> container; tot: per container. */
export interface RU { R: Record<TRole, M2>; byC: Record<TRole, M2>; comp: M2; prod: M2; tot: Map<string, V5>; total: number; }

/** An open task list: what it shows, and the task to open on arrival. */
export interface TaskListReq { title: string; sub: string; q: TaskQuery; open?: string; }

interface Saved { role?: TRole; win?: TWin; }
const KEY = 'plexus-tasks';

@Injectable({ providedIn: 'root' })
export class TaskStore {
  private api = inject(Api);
  private g = inject(GraphStore);

  readonly role = signal<TRole>('a');
  readonly win = signal<TWin>(30);
  readonly ru = signal<RU | null>(null);
  readonly meta = signal<TaskMeta | null>(null);
  readonly list = signal<TaskListReq | null>(null);
  readonly winText = computed(() => WIN[String(this.win())]);
  private seq = 0;

  constructor() {
    try {
      const s: Saved = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (s.role && s.role in ROLE) this.role.set(s.role);
      if (s.win !== undefined && String(s.win) in WIN) this.win.set(s.win);
    } catch { /* storage may be unavailable */ }
    effect(() => {
      const v: Saved = { role: this.role(), win: this.win() };
      try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ }
    });
    // the rollup follows the window and the graph (a sync changes both)
    effect(() => {
      const w = this.win(); this.g.version();
      if (this.g.ready()) untracked(() => this.load(w));
    });
  }

  private async load(w: number) {
    const n = ++this.seq;
    try {
      const [r, m] = await Promise.all([this.api.rollup(w), this.meta() ? Promise.resolve(this.meta()!) : this.api.taskMeta()]);
      if (n !== this.seq) return;
      this.meta.set(m);
      this.ru.set(this.index(r));
    } catch (e) { console.error('Could not load Jira tasks', e); }
  }

  private index(r: Rollup): RU {
    const two = (): M2 => new Map();
    const put = (m: M2, x: string, y: string, v: V5) => { let a = m.get(x); if (!a) m.set(x, a = new Map()); a.set(y, v); };
    const ru: RU = { R: { a: two(), t: two(), r: two() }, byC: { a: two(), t: two(), r: two() }, comp: two(), prod: two(), tot: new Map(), total: r.total };
    for (const x of r.rows) {
      if (!this.g.nodes.has(x.a) || !this.g.nodes.has(x.b)) continue;
      if (x.r === 'tot') ru.tot.set(x.b, x.v);
      else if (x.r === 'comp') put(ru.comp, x.a, x.b, x.v);
      else if (x.r === 'prod') put(ru.prod, x.a, x.b, x.v);
      else { put(ru.R[x.r], x.a, x.b, x.v); put(ru.byC[x.r], x.b, x.a, x.v); }
    }
    return ru;
  }

  /** An epic stands for itself; a project for its own tasks with no epic and its epics' tasks. */
  contsOf(id: string) {
    const n = this.g.nodes.get(id);
    return n?.type === 'project' ? [id, ...(this.g.ch.get(id) ?? []).filter(c => this.g.nodes.get(c)?.type === 'epic')] : [id];
  }

  /** Who or what an entity is tied to through tasks, busiest first: a person's epics, an epic's people, a component's epics. */
  taskLinks(id: string): { id: string; v: V5 }[] {
    const ru = this.ru(), n = this.g.nodes.get(id);
    if (!ru || !n) return [];
    const r = this.role();
    let m: Map<string, V5> | undefined;
    if (n.type === 'employee') m = ru.R[r].get(id);
    else if (n.type === 'epic' || n.type === 'project') {
      m = new Map();
      for (const c of this.contsOf(id)) ru.byC[r].get(c)?.forEach((v, k) => addV(m!.get(k) ?? m!.set(k, z()).get(k)!, v));
    } else if (n.type === 'component') m = ru.comp.get(id);
    else if (n.type === 'product') m = ru.prod.get(id);
    return m ? [...m].filter(([o]) => o !== id).map(([o, v]) => ({ id: o, v })).sort((a, b) => vsum(b.v) - vsum(a.v)) : [];
  }

  linkLabel(type: string) {
    const r = ROLE[this.role()];
    return type === 'employee' ? `Task epics · as ${r}` : type === 'epic' || type === 'project' ? `Task ${r}s` : 'Task epics';
  }

  linkTitle(type: string, v: V5) {
    const n = vsum(v);
    return `${n} task${n === 1 ? '' : 's'}${['employee', 'epic', 'project'].includes(type) ? ' as ' + ROLE[this.role()] : ''} · ${vopen(v)} open${v[3] ? ` · ${v[3]} blocked` : ''} (${this.winText()})`;
  }

  /** Opens the task list over the stage. The window and role default to the header's. */
  open(title: string, q: TaskQuery, sub?: string, openKey?: string) {
    this.list.set({ title, sub: sub ?? this.winText(), q: { window: this.win(), role: this.role(), ...q }, open: openKey });
  }

  jiraLink(key: string) { const u = this.meta()?.jiraUrl; return u ? `${u}/browse/${encodeURIComponent(key)}` : null; }
}
