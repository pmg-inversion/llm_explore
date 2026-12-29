import { NgTemplateOutlet } from '@angular/common';
import { AfterViewInit, Component, ElementRef, HostListener, Injector, OnDestroy, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Box, Group, Grouping, PC, PlaneLayout, groupingsFor, layoutPlane, layoutTaskPlane } from '../core/groupings';
import { Api } from '../core/api';
import { CATS, PRIO, ROLE, TaskStore, scntTxt, vopen, vsum } from '../core/tasks';
import { NodeRef, TaskView, V5 } from '../core/models';
import { GraphStore } from '../core/store';

interface P3 { x: number; y: number; z: number; l: number; }
type Pt = [number, number, number, number];

const ease = (t: number) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const MS = 650;

/**
 * 3D layers: one horizontal plane per kind of entity, drawn on a 2D canvas with a hand-rolled projection
 * (no WebGL library, starts instantly). The list on the right names every entity of a layer.
 *
 * Clicking a layer's name brings that layer forward as a flat plane: its entities are laid out in boxes
 * by one of the layer's groupings (org structure, role, project...). An entity in several groups appears
 * in each, and its copies are tied together under the mouse.
 */
@Component({
  selector: 'app-layers-view',
  host: { class: 'view' },
  imports: [NgTemplateOutlet],
  template: `
    <canvas #cv id="c3" aria-label="3D layered graph"
      (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)"
      (pointerleave)="leaveCanvas()" (dblclick)="dbl($event)" (wheel)="wheel($event)"></canvas>
    @if (store.plane() !== null) {
      <div #gbar id="gbar">
        <button id="pexit" (click)="exitPlane()" aria-label="Back to all layers">← All layers</button>
        <b>{{ store.layers()[store.plane()!] }}</b><span>Group by</span>
        <div class="seg" role="group" aria-label="Group by">
          @for (g of groupings()[store.plane()!]; track g.id) {
            <button [attr.aria-pressed]="g.id === grouping()?.id" (click)="setGrouping(g.id)">{{ g.label }}</button>
          }
        </div>
        @if (store.plane() === tlay()) { <span>{{ ts.winText() }}{{ grouping()?.id === 'people' ? ' · people as ' + role[ts.role()] : '' }}</span> }
      </div>
    }
    <div id="lay" [class.q]="!!q()" [class.pl]="store.plane() !== null" (pointerleave)="listLeave()">
      <input id="lq" type="search" placeholder="Find in layers…" autocomplete="off" aria-label="Find an entity in the layers"
             [value]="q()" (input)="q.set($any($event.target).value)" (keydown)="qKey($event)">
      <div id="lyl">
        @for (l of layerList(); track l.index) {
          <section class="ly" (pointerenter)="lay.set(l.index)" (focusin)="lay.set(l.index)">
            <button class="lh" (click)="enterPlane(l.index)" [attr.aria-label]="l.name + ', ' + l.count + (l.conts ? ' tasks' : ' entities') + '. Open as a plane'"
                    [title]="l.conts ? 'Bring the tasks forward and group them' : 'Bring this layer forward and group its entities'">
              <span>{{ l.name }}</span><small>{{ l.count }}</small>
            </button>
            <ul>
              @if (l.conts) {
                <li class="tg">Epics by open tasks · {{ l.conts.total }}</li>
                @for (c of l.conts.top; track c.id) {
                  <li><button class="li t-{{ node(c.id).type }}" [class.cur]="c.id === store.focus()"
                              (pointerenter)="hover.set(c.id)" (focus)="hover.set(c.id)" (click)="pick(c.id)">
                    <i></i><span>{{ node(c.id).title }}{{ node(c.id).type === 'project' ? ' (no epic)' : '' }}</span><small>{{ c.open }} open</small></button></li>
                }
              }
              @for (g of l.groups; track g.type) {
                @if (l.groups.length > 1) { <li class="tg">{{ g.name }} · {{ g.items.length }}</li> }
                @for (n of g.items; track n.id) {
                  <li><button class="li t-{{ n.type }}" [class.cur]="n.id === store.focus()"
                              (pointerenter)="hover.set(n.id)" (focus)="hover.set(n.id)" (click)="pick(n.id)">
                    <i></i><span>{{ n.title }}</span><small>{{ n.sub }}</small></button></li>
                }
              }
            </ul>
          </section>
        }
      </div>
      <ul id="lres">
        @for (n of matches(); track n.id) {
          <li><button class="li t-{{ n.type }}" [class.cur]="n.id === store.focus()"
                      (pointerenter)="hover.set(n.id)" (click)="pick(n.id)"><i></i><span>{{ n.title }}</span><small>{{ n.sub }}</small></button></li>
        } @empty { @if (q()) { <li class="tg">No matches</li> } }
      </ul>
      @if (plan(); as L) {
        <div id="lyp">
          <div class="pt"><span>{{ L.root.label }}</span><small>{{ L.total }} · {{ L.g.label.toLowerCase() }}</small></div>
          @if (L.root.items.length) { <ul><ng-container *ngTemplateOutlet="items; context: { $implicit: L.root.items }" /></ul> }
          @for (c of L.root.list; track c.key) { <ng-container *ngTemplateOutlet="grp; context: { $implicit: c, d: 0 }" /> }
        </div>
      }
    </div>

    <ng-template #items let-ids>
      @for (id of ids; track id) {
        @if (plan()?.tp; as tp) {
          @if (!planeMatch() || planeMatch()!.has(id)) {
            <li><button class="li" [attr.data-k]="id" (pointerenter)="hover.set(id)" (focus)="hover.set(id)" (click)="openTask(id)">
              <i [style.background]="'var(--s-' + tp.tasks[id].cat + ')'"></i><span>{{ id }} {{ tp.tasks[id].title }}</span>
              <small>{{ (plan()?.copies?.[id] ?? 1) > 1 ? '×' + plan()!.copies[id] : tp.tasks[id].status }}</small></button></li>
          }
        } @else if (!planeMatch() || planeMatch()!.has(id)) {
          <li><button class="li t-{{ node(id).type }}" [class.cur]="id === store.focus()"
                      (pointerenter)="hover.set(id)" (focus)="hover.set(id)" (click)="pickInPlane(id)">
            <i></i><span>{{ node(id).title }}</span><small>{{ (plan()?.copies?.[id] ?? 1) > 1 ? '×' + plan()!.copies[id] : node(id).sub }}</small></button></li>
        }
      }
    </ng-template>
    <ng-template #grp let-g let-d="d">
      @if (!planeMatch() || hasMatch(g)) {
        <details class="pg" [open]="planeMatch() ? true : (d === 0 ? (plan()?.root?.n ?? 0) <= 160 : g.n <= 12)" [style.--d]="d">
          <summary (click)="zoomTo(g)" (pointerenter)="hoverBox(g)">
            @if (g.ent) { <i class="t-{{ node(g.ent).type }}"></i> }<span>{{ g.label }}</span><small>{{ g.n }}</small>
          </summary>
          @if (g.cats) { <span class="sbar" style="margin:0 8px 4px 25px" [title]="sct(g.cats)">@for (x of g.cats; track $index) { @if (x) { <i [style.flex]="x" [style.background]="'var(--s-' + cats[$index] + ')'"></i> } }</span> }
          @if (g.items.length) {
            <ul><ng-container *ngTemplateOutlet="items; context: { $implicit: g.items }" />
              @if (g.more && !planeMatch()) { <li><button class="li" [attr.data-more]="g.key" (click)="moreTasks(g)"><span style="color:var(--acc)">+{{ g.more }} more…</span></button></li> }
            </ul>
          }
          @for (c of g.list; track c.key) { <ng-container *ngTemplateOutlet="grp; context: { $implicit: c, d: d + 1 }" /> }
        </details>
      }
    </ng-template>
  `,
})
export class LayersView implements AfterViewInit, OnDestroy {
  protected store = inject(GraphStore);
  protected ts = inject(TaskStore);
  private api = inject(Api);
  private injector = inject(Injector);
  protected role = ROLE; protected cats = CATS; protected sct = scntTxt;
  /** The layer of Jira tasks: no entities, a pie per epic in the stack, tasks one by one on its plane. */
  protected tlay = computed(() => this.store.meta()?.taskLayer ?? -1);
  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private cvRef = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private gbarRef = viewChild<ElementRef<HTMLElement>>('gbar');

  protected q = signal('');
  protected hover = signal<string | null>(null);
  protected lay = signal<number | null>(null);
  /** The laid-out plane, kept during the exit animation. */
  protected plan = signal<PlaneLayout | null>(null);

  protected groupings = computed(() => (this.store.version(), groupingsFor(this.store)));
  protected grouping = computed<Grouping | null>(() => {
    const l = this.store.plane();
    if (l === null) return null;
    const gs = this.groupings()[l] ?? [];
    return gs.find(g => g.id === this.store.groupBy()[l]) ?? gs[0] ?? null;
  });

  protected layerList = computed(() => {
    this.store.version();
    const ru = this.ts.ru(), tl = this.tlay();
    const byLayer = this.store.layers().map((name, index) => ({ name, index, items: [] as NodeRef[] }));
    this.store.nodes.forEach(n => byLayer[this.store.layer(n.type)]?.items.push(n));
    return byLayer.map(l => {
      const types = [...new Set(l.items.map(n => n.type))];
      if (l.index === tl) {
        const cs = ru ? [...ru.tot].sort((a, b) => vopen(b[1]) - vopen(a[1]) || vsum(b[1]) - vsum(a[1])) : [];
        return { name: l.name, index: l.index, count: ru?.total ?? 0, groups: [], conts: { total: cs.length, top: cs.slice(0, 80).map(([id, v]) => ({ id, open: vopen(v) })) } };
      }
      return {
        conts: null as null | { total: number; top: { id: string; open: number }[] },
        name: l.name, index: l.index, count: l.items.length,
        groups: types.map(t => ({ type: t, name: this.store.typeName(t), items: l.items.filter(n => n.type === t).sort((a, b) => a.title.localeCompare(b.title)) })),
      };
    });
  });

  /** Search across all layers (the stack), or within the plane's layer, attributes included. */
  protected matches = computed(() => {
    const s = this.q().trim().toLowerCase();
    if (!s || this.store.plane() !== null) return [];
    return [...this.store.nodes.values()]
      .filter(n => (n.title + ' ' + n.sub + ' ' + this.store.typeName(n.type)).toLowerCase().includes(s))
      .sort((a, b) => this.store.layer(a.type) - this.store.layer(b.type) || a.title.localeCompare(b.title));
  });
  private matchSet = computed(() => { const m = this.matches(); return m.length ? new Set(m.map(n => n.id)) : null; });
  protected planeMatch = computed(() => {
    const s = this.q().trim().toLowerCase(), l = this.store.plane();
    if (!s || l === null) return null;
    if (l === this.tlay()) { const m = this.plan()?.tp?.matches; return m ? new Set(m) : null; }
    const hits = new Set<string>();
    this.store.nodes.forEach(n => {
      if (this.store.layer(n.type) !== l) return;
      const a = Object.values(this.store.attrs.get(n.id) ?? {}).flat().join(' ');
      if ((n.title + ' ' + n.sub + ' ' + a).toLowerCase().includes(s)) hits.add(n.id);
    });
    return hits;
  });

  private pos = new Map<string, P3>();
  private proj: { id: string; x: number; y: number; r: number; tile?: boolean }[] = [];
  private PP = new Map<string, Pt>();
  private quads: Pt[][] = [];
  private labs: { x0: number; x1: number; y0: number; y1: number }[] = [];
  private yaw = .7; private pitch = .5; private zoom = 1; private auto = true;
  private raf = 0;
  private drag: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
  private canvasHover: string | null = null;
  private col: Record<string, string> = {};
  private font = 'system-ui';
  private mo?: MutationObserver;
  private ro?: ResizeObserver;
  /** Layer spacing; the stack is centred on its middle layer. */
  private readonly SPL = 80;
  private lmid() { return (this.store.layers().length - 1) / 2; }
  /** Pies of the tasks layer, projected: one per container (epic, or project for tasks with no epic). */
  private TP = new Map<string, Pt>();
  private reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // plane state: transition (t 0..1), view transform, hovered box, drag
  private pt = 0; private pdir = 0; private pt0 = 0;
  private k = 1; private tx = 0; private ty = 0; private kfit = 1;
  private anim: { from: { k: number; tx: number; ty: number }; to: { k: number; tx: number; ty: number }; t0: number } | null = null;
  private hb: number | null = null;
  private pdrag: { x: number; y: number; tx: number; ty: number; moved: boolean } | null = null;
  private boxOf = new Map<Group, number>();
  private tcache = new Map<string, string>();

  constructor() {
    // hovering in the list names the entity in the hint, like hovering its dot
    effect(() => { const h = this.hover(); if (this.store.plane() !== null && !this.q()) untracked(() => this.hint(h)); });
    effect(() => {
      const m = this.planeMatch(), l = this.store.plane();
      if (l === null) return;
      untracked(() => m ? this.store.hint.set(`${m.size} match${m.size === 1 ? '' : 'es'} in ${this.store.layers()[l]}${l === this.tlay() ? '. Matching tasks come first in every box' : ''}`) : this.hint());
    });
    // the task plane follows the header's filters, and asks the server to search (matching tasks come first in each box)
    let qT = 0, firstQ = true;
    effect(() => {
      this.ts.ru(); this.ts.role(); const q = this.q();
      untracked(() => {
        if (firstQ) { firstQ = false; return; }
        if (this.store.plane() !== this.tlay() || !this.plan()) return;
        clearTimeout(qT); qT = window.setTimeout(() => this.build(true), q ? 220 : 0);
      });
    });
  }

  ngAfterViewInit() {
    effect(() => { this.store.version(); untracked(() => this.layout()); }, { injector: this.injector });
    // (re)build the plane when the layer, the grouping or the data change; wait one frame for the toolbar to render
    let first = true;
    effect(() => {
      const l = this.store.plane(), g = this.grouping(); this.store.version();
      untracked(() => {
        if (l === null) {
          if (this.pt > 0 && !first) { this.pdir = -1; this.pt0 = performance.now() - (1 - this.pt) * MS; }
          this.hint(); first = false; return;
        }
        if (first || this.reduce) this.pt = 1;
        else if (this.pt < 1) { this.pdir = 1; this.pt0 = performance.now() - this.pt * MS; }
        first = false;
        this.auto = false;
        requestAnimationFrame(() => { if (g) this.build(); });
      });
    }, { injector: this.injector });
    this.readColours();
    this.mo = new MutationObserver(() => this.readColours());
    this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', this.readColours);
    let rzT = 0;
    this.ro = new ResizeObserver(() => { clearTimeout(rzT); rzT = window.setTimeout(() => { if (this.store.plane() !== null) this.build(); }, 80); });
    this.ro.observe(this.host);
    const loop = () => {
      this.tick(performance.now());
      if (this.auto && !this.hovered() && this.store.plane() === null && !this.pt) this.yaw += .0018;
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.raf);
    this.mo?.disconnect();
    this.ro?.disconnect();
    matchMedia('(prefers-color-scheme: dark)').removeEventListener('change', this.readColours);
  }

  protected node(id: string) { return this.store.nodes.get(id)!; }
  private hovered() { return this.hover() ?? this.canvasHover; }

  private readColours = () => {
    const probe = document.createElement('span');
    this.host.append(probe);
    const c = (v: string) => { probe.style.color = v; return getComputedStyle(probe).color; };
    Object.keys(this.store.meta()?.types ?? {}).forEach(t => this.col[t] = c(`var(--t-${t})`));
    this.col['ink'] = c('var(--ink)'); this.col['mute'] = c('var(--mute)'); this.col['bg'] = c('var(--bg)'); this.col['acc'] = c('var(--acc)');
    CATS.forEach(k => this.col['s_' + k] = c(`var(--s-${k})`));
    this.font = getComputedStyle(document.documentElement).getPropertyValue('--f').trim() || 'system-ui';
    probe.remove();
  };

  /**
   * Spread each layer's entities on its plane: a sunflower start (even spacing, siblings side by side), then
   * short-range repulsion keeps the spacing while springs pull linked entities together. Long-range
   * repulsion would push a big layer onto its rim.
   */
  private layout() {
    const R = 230, ids = [...this.store.nodes.keys()], ix = new Map(ids.map((id, i) => [id, i]));
    const X = new Float64Array(ids.length), Z = new Float64Array(ids.length);
    const by: number[][] = this.store.layers().map(() => []);
    ids.forEach((id, i) => by[this.store.layer(this.node(id).type)]?.push(i));
    const key = (i: number) => (this.store.par.get(ids[i])?.[0] ?? '') + '|' + this.node(ids[i]).type + '|' + this.node(ids[i]).title;
    by.forEach(a => {
      a.sort((p, q) => key(p) < key(q) ? -1 : 1);
      a.forEach((i, j) => { const r = R * .96 * Math.sqrt((j + .5) / a.length), an = j * 2.399963; X[i] = Math.cos(an) * r; Z[i] = Math.sin(an) * r; });
    });
    const all = this.store.edges.map(e => [ix.get(e.s)!, ix.get(e.d)!] as const);
    this.pos.clear();
    by.forEach((a, l) => {
      const inL = new Uint8Array(ids.length); a.forEach(i => inL[i] = 1);
      const es = all.filter(([u, v]) => inL[u] || inL[v]);
      const s2 = R * R * Math.PI / Math.max(a.length, 1), s = Math.sqrt(s2), its = a.length > 1500 ? 40 : 150;
      const dx_ = new Float64Array(ids.length), dz_ = new Float64Array(ids.length);
      for (let it = 0; it < its; it++) {
        const cool = 1 - it / its;
        a.forEach(i => { dx_[i] = 0; dz_[i] = 0; });
        for (let p = 0; p < a.length; p++) for (let q = p + 1; q < a.length; q++) {
          const i = a[p], j = a[q], dx = X[i] - X[j], dz = Z[i] - Z[j], d2 = dx * dx + dz * dz + .01;
          if (d2 > s2 * 4) continue;
          const f = .08 * (s2 / d2 - .25);
          dx_[i] += dx * f; dz_[i] += dz * f; dx_[j] -= dx * f; dz_[j] -= dz * f;
        }
        for (const [u, v] of es) {
          const dx = X[v] - X[u], dz = Z[v] - Z[u];
          if (inL[u]) { dx_[u] += dx * .006; dz_[u] += dz * .006; }
          if (inL[v]) { dx_[v] -= dx * .006; dz_[v] -= dz * .006; }
        }
        a.forEach(i => {
          let vx = dx_[i], vz = dz_[i];
          const m = Math.hypot(vx, vz), cap = s * .3 * cool + .2;
          if (m > cap) { vx *= cap / m; vz *= cap / m; }
          X[i] += vx; Z[i] += vz;
          const r = Math.hypot(X[i], Z[i]); if (r > R) { X[i] *= R / r; Z[i] *= R / r; }
        });
      }
      a.forEach(i => this.pos.set(ids[i], { x: X[i], z: Z[i], y: (l - this.lmid()) * this.SPL, l }));
    });
  }

  // ---------- plane ----------

  protected enterPlane(l: number) {
    if (this.store.plane() === l) return;
    this.hover.set(null); this.lay.set(null); this.q.set(''); this.hb = null;
    this.store.plane.set(l);
  }

  protected exitPlane() {
    if (this.store.plane() === null) return;
    this.q.set(''); this.hover.set(null); this.hb = null;
    this.store.plane.set(null);
  }

  protected setGrouping(id: string) {
    const l = this.store.plane();
    if (l !== null) this.store.groupBy.update(g => ({ ...g, [l]: id }));
  }

  private area() {
    const cv = this.cvRef().nativeElement, W = cv.clientWidth, H = cv.clientHeight, Wv = W > 760 ? W - 270 : W;
    const gb = this.gbarRef()?.nativeElement;
    return { x0: 16, y0: gb ? gb.offsetTop + gb.offsetHeight + 14 : 96, x1: Wv - 16, y1: H - 44 };
  }

  private bseq = 0;
  /** keepView: a search or a filter on the task plane changes the cells, not the place the user is looking at. */
  private async build(keepView = false) {
    const l = this.store.plane(), g = this.grouping();
    if (l === null || !g) return;
    const a = this.area(), n = ++this.bseq;
    // shelves come out taller than asked, so aim a little wider than the free area
    const aspect = Math.max(.8, 1.3 * (a.x1 - a.x0) / Math.max(200, a.y1 - a.y0));
    let L: PlaneLayout;
    if (g.tasks) {
      const tp = await this.api.taskPlane(g.id, this.ts.role(), this.ts.win(), this.q().trim());
      if (n !== this.bseq || this.store.plane() !== l) return;
      L = layoutTaskPlane(tp, this.store.layers()[l] ?? '', g, aspect);
    } else L = layoutPlane(this.store, l, g, aspect);
    const same = keepView && this.plan()?.g === g && this.plan()!.w === L.w && this.plan()!.h === L.h;
    this.boxOf = new Map(L.boxes.map((b, i) => [b.g, i]));
    this.plan.set(L);
    if (!same) this.fit(null, true);
    if (!this.q()) this.hint();
  }

  protected task(k: string): TaskView | undefined { return this.plan()?.tp?.tasks[k]; }

  protected openTask(k: string) {
    const t = this.task(k); if (!t) return;
    this.ts.open(`${t.key} · ${t.title}`, { keys: [t.key], window: -1 }, `${t.type}${t.c ? ' in ' + this.store.title(t.c) : ''}`, t.key);
  }

  protected moreTasks(g: Group) {
    const L = this.plan(); if (!L || !g.full) return;
    this.ts.open(g.label, { keys: g.full }, `${L.root.label} · ${L.g.label.toLowerCase()} · ${this.ts.winText()}`);
  }

  private fit(b: { x: number; y: number; w: number; h: number } | null, instant: boolean) {
    const L = this.plan(); if (!L) return;
    const a = this.area(), r = b ?? { x: 0, y: 0, w: L.w, h: L.h };
    const k = Math.min((a.x1 - a.x0) / Math.max(r.w, 1), (a.y1 - a.y0) / Math.max(r.h, 1), b ? 1.6 : 1.15);
    const to = { k, tx: a.x0 + ((a.x1 - a.x0) - r.w * k) / 2 - r.x * k, ty: a.y0 + ((a.y1 - a.y0) - r.h * k) / 2 - r.y * k };
    if (!b) this.kfit = k;
    if (instant || this.reduce) { this.k = to.k; this.tx = to.tx; this.ty = to.ty; }
    else this.anim = { from: { k: this.k, tx: this.tx, ty: this.ty }, to, t0: performance.now() };
  }

  protected zoomTo(g: Group) { const i = this.boxOf.get(g); if (i !== undefined) this.fit(this.plan()!.boxes[i], false); }
  protected hoverBox(g: Group) { this.hb = this.boxOf.get(g) ?? null; this.hover.set(null); }
  protected hasMatch(g: Group) { const m = this.planeMatch(); return !m || [...g.all].some(i => m.has(i)); }

  protected listLeave() { this.hover.set(null); this.lay.set(null); this.hb = null; }

  private hint(id?: string | null) {
    const L = this.plan(), l = this.store.plane();
    if (l === null || !L) {
      this.store.hint.set('One layer per entity type. Click a layer\'s name, here or in the list, to bring it forward and group its entities. Hover a dot to name everything linked to it. Drag to orbit, scroll to zoom, double-click to open in Focus.');
      return;
    }
    if (L.tp) {
      const k = id ? L.tp.tasks[id] : undefined;
      if (!k) { this.store.hint.set(`Jira tasks grouped by ${L.g.label.toLowerCase()}: ${L.total} tasks (${this.ts.winText()}) in ${L.groups} group${L.groups === 1 ? '' : 's'}. Each box shows its ${L.tp.cap} most urgent tasks; zoom out for status bars. Click a task for its details, a box title to zoom in, Esc for all layers.`); return; }
      const gs = (L.by[k.key] ?? []).map(c => c.g.label), nm = (x: string | null) => x ? this.store.title(x) : 'nobody';
      this.store.hint.set(`${k.key} · ${k.title} · ${k.status} · ${k.type}, ${PRIO[k.prio]} priority · assignee ${nm(k.a)}${k.t ? ' · tester ' + nm(k.t) : ''}${k.r ? ' · reporter ' + nm(k.r) : ''}${gs.length > 1 ? ` · in ${gs.length} groups: ${gs.join(', ')}` : ''}`);
      return;
    }
    if (!id) {
      this.store.hint.set(`${this.store.layers()[l]} grouped by ${L.g.label.toLowerCase()}: ${L.total} entities in ${L.groups} group${L.groups === 1 ? '' : 's'}. Scroll to zoom, drag to pan, click a box title to zoom into it, Esc for all layers.`);
      return;
    }
    const n = this.node(id), gs = (L.by[id] ?? []).map(c => c.g.label), k: Record<string, number> = {};
    (this.store.lat.get(id) ?? []).forEach(x => { const lb = (this.store.meta()?.links[x.t]?.[x.dir] ?? x.t).toLowerCase(); k[lb] = (k[lb] ?? 0) + 1; });
    const links = Object.entries(k).map(([a, b]) => `${a} ${b}`).join(' · ');
    this.store.hint.set(`${n.title}${n.sub ? ' · ' + n.sub : ''}${gs.length > 1 ? ` · in ${gs.length} groups: ${gs.join(', ')}` : ''}${links ? ' · ' + links : ''}`);
  }

  private tick(now: number) {
    if (this.pdir) {
      let t = Math.min(1, Math.max(0, (now - this.pt0) / MS));
      if (this.pdir < 0) t = 1 - t;
      this.pt = t;
      if (t === 1 && this.pdir > 0 || t === 0 && this.pdir < 0) { if (this.pdir < 0) this.plan.set(null); this.pdir = 0; }
    }
    if (this.anim) {
      const a = this.anim, u = Math.min(1, (now - a.t0) / 320), e = ease(u);
      this.k = a.from.k + (a.to.k - a.from.k) * e; this.tx = a.from.tx + (a.to.tx - a.from.tx) * e; this.ty = a.from.ty + (a.to.ty - a.from.ty) * e;
      if (u === 1) this.anim = null;
    }
  }

  private fitText(ctx: CanvasRenderingContext2D, s: string, w: number) {
    const key = s + '|' + Math.round(w) + '|' + ctx.font;
    let v = this.tcache.get(key);
    if (v === undefined) {
      v = s;
      if (ctx.measureText(v).width > w) { while (v.length > 1 && ctx.measureText(v + '…').width > w) v = v.slice(0, -1); v = v.length > 1 ? v + '…' : ''; }
      if (this.tcache.size > 6000) this.tcache.clear();
      this.tcache.set(key, v);
    }
    return v;
  }

  private drawPlane(ctx: CanvasRenderingContext2D, W: number, H: number) {
    const L = this.plan(), l = L ? this.store.layers().indexOf(L.root.label) : -1;
    if (!L) return;
    const C = this.col, t = ease(this.pt), k = this.k, F = this.font, focus = this.store.focus();
    const S = (x: number, y: number) => [this.tx + x * k, this.ty + y * k];
    const a = this.area(), lit = this.quads[l];
    const rr = (x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
    // the layer's plane flies from its place in the stack to the front and flattens
    const end = [[a.x0 - 8, a.y0 - 8], [a.x1 + 8, a.y0 - 8], [a.x1 + 8, a.y1 + 8], [a.x0 - 8, a.y1 + 8]];
    const q = lit ? end.map((p, i) => [lit[i][0] + (p[0] - lit[i][0]) * t, lit[i][1] + (p[1] - lit[i][1]) * t]) : end;
    ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    ctx.globalAlpha = .05; ctx.fillStyle = C['acc']; ctx.fill(); ctx.globalAlpha = .4 * (1 - t) + .12; ctx.strokeStyle = C['acc']; ctx.lineWidth = 1.2; ctx.stroke();
    const ba = Math.max(0, (this.pt - .45) / .55);
    const hovBox: Box | null = this.hb !== null ? L.boxes[this.hb] ?? null : null, hov = this.hovered();
    const match = this.planeMatch();
    const em = match ?? (hov ? new Set([hov]) : hovBox ? hovBox.g.all : null);
    const named = match ? (match.size <= 40 ? match : new Set<string>()) : new Set(hov ? [hov] : []);
    const near = new Set([focus, ...(this.store.adj.get(focus) ?? [])]);
    const tasks = L.tp, TK = tasks?.tasks ?? {};
    ctx.save(); ctx.beginPath(); ctx.rect(0, (a.y0 - 10) * t, a.x1 + 12, H); ctx.clip();
    for (const b of L.boxes) {
      const [x, y] = S(b.x, b.y), w = b.w * k, h = b.h * k;
      if (x > W || y > H || x + w < 0 || y + h < 0) continue;
      const on = hovBox === b, isF = b.g.ent === focus;
      ctx.globalAlpha = ba * (on ? .1 : .035 + Math.min(b.d, 3) * .012); ctx.fillStyle = on || isF ? C['acc'] : C['ink'];
      rr(x, y, w, h, Math.min(10, 10 * k)); ctx.fill();
      ctx.globalAlpha = ba * (on || isF ? .8 : .16); ctx.strokeStyle = on || isF ? C['acc'] : C['ink']; ctx.lineWidth = on || isF ? 1.5 : 1; ctx.stroke();
      // tasks: the status mix of everything in the box, as a strip along its top edge
      if (tasks && b.g.cats && w > 24 && !(k < .42 && !b.g.list.length)) {
        const inset = Math.min(10, 10 * k), bw = w - 2 * inset, bh = Math.max(2, 3.2 * k), tot = vsum(b.g.cats);
        let ox = x + inset; ctx.globalAlpha = ba * (em && !on && ![...b.g.all].some(i => em.has(i)) ? .3 : .95);
        b.g.cats.forEach((v, i) => { if (!v) return; const ww = bw * v / tot; ctx.fillStyle = C['s_' + CATS[i]]; ctx.fillRect(ox, y + .5, ww, bh); ox += ww; });
      }
      if (w < 46 || (tasks && b.d > 1 && k < .42)) continue;
      const fs = Math.max(11.5, Math.min(13.5, 12.5 * k)), hy = y + Math.max(PC.head * k * .62, 9) + fs * .3;
      let hx = x + Math.max(6, PC.pad * k);
      ctx.globalAlpha = ba;
      if (b.g.ent) { ctx.fillStyle = C[this.node(b.g.ent).type]; ctx.beginPath(); ctx.arc(hx + 4, hy - fs * .32, 4, 0, 7); ctx.fill(); hx += 13; }
      ctx.font = `700 ${fs}px ${F}`; ctx.textAlign = 'left';
      const cnt = ' · ' + b.g.n, cw = ctx.measureText(cnt).width, lab = this.fitText(ctx, b.g.label, w - (hx - x) - cw - 8);
      if (!lab) continue;
      if (PC.head * k < 18) { ctx.lineWidth = 3.5; ctx.strokeStyle = C['bg']; ctx.strokeText(lab, hx, hy); }
      ctx.fillStyle = b.g.ent ? C['ink'] : C['mute']; ctx.fillText(lab, hx, hy);
      const lw = ctx.measureText(lab).width;
      ctx.font = `400 ${fs}px ${F}`; ctx.fillStyle = C['mute']; ctx.fillText(cnt, hx + lw, hy);
    }
    // copies of the entity under the mouse are tied together, so one person in two groups reads as one person
    const hv = hov ? L.by[hov] : null;
    if (hv && hv.length > 1 && this.pt === 1) {
      ctx.globalAlpha = .75; ctx.strokeStyle = C['acc']; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
      const [x0, y0] = S(hv[0].x + 9, hv[0].y + PC.ch / 2);
      hv.slice(1).forEach(c => { const [x1, y1] = S(c.x + 9, c.y + PC.ch / 2); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - 40, x1, y1); ctx.stroke(); });
      ctx.setLineDash([]);
    }
    const showAll = k >= .74 && this.pt > .85, fs = Math.max(10, Math.min(14, 12.5 * k)), r = Math.max(2.6, Math.min(5, 4.2 * k));
    const late: [{ title: string }, number, number, boolean][] = [];
    // tasks, zoomed far out: each box's tasks become one status bar instead of a crowd of dots
    if (tasks && k < .42) {
      for (const ar of L.areas) {
        const [x, y] = S(ar.x, ar.y + 2), w = ar.w * k, h = Math.max(3, Math.min(ar.h * k - 2 * k, 9)), v = ar.g.icats!, tot = vsum(v);
        if (x > W || y > H || x + w < 0 || y + h < 0 || !tot) continue;
        let ox = x; ctx.globalAlpha = ba * (em && !ar.g.full!.some(i => em.has(i)) ? .2 : .85);
        v.forEach((n, i) => { if (!n) return; const ww = w * n / tot; ctx.fillStyle = C['s_' + CATS[i]]; ctx.fillRect(ox, y, ww, h); ox += ww; });
      }
      ctx.restore(); ctx.globalAlpha = 1; return;
    }
    const tnear = tasks ? new Set(Object.values(TK).filter(t => t.a === focus || t.t === focus || t.r === focus || t.c === focus || t.p === focus || t.comps.includes(focus)).map(t => t.key)) : null;
    for (const c of L.cells) {
      const tk = tasks ? TK[c.id] : undefined;
      if (tasks && !tk) continue;
      const n: { title: string; type: string } = tk ? { title: `${tk.key}  ${tk.title}`, type: '' } : this.node(c.id);
      // entities fly in from their dot in the stack, tasks from their epic's pie
      const p3 = tk ? (tk.c ? this.TP.get(tk.c) : undefined) : this.PP.get(c.id);
      let [x, y] = S(c.x + 9, c.y + PC.ch / 2);
      if (t < 1 && p3) { x = p3[0] + (x - p3[0]) * t; y = p3[1] + (y - p3[1]) * t; }
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      const isF = !tk && c.id === focus, isN = !isF && (tk ? tnear!.has(c.id) : near.has(c.id)), dim = !!em && !em.has(c.id);
      ctx.globalAlpha = dim ? .18 : 1; ctx.fillStyle = tk ? C['s_' + tk.cat] : C[n.type];
      ctx.beginPath(); ctx.arc(x, y, isF ? r * 1.5 : r, 0, 7); ctx.fill();
      if (isF || isN || c.id === hov) {
        ctx.globalAlpha = isF ? .45 : .7; ctx.strokeStyle = isF ? C[n.type] : C['acc']; ctx.lineWidth = isF ? 4 : 1.6;
        ctx.beginPath(); ctx.arc(x, y, (isF ? r * 1.5 : r) + 3, 0, 7); ctx.stroke();
      }
      if (showAll) {
        ctx.globalAlpha = dim ? .3 : 1; ctx.font = `${isF ? 800 : isN ? 700 : 400} ${fs}px ${F}`; ctx.fillStyle = C['ink']; ctx.textAlign = 'left';
        const many = (L.copies[c.id] ?? 1) > 1;
        const txt = this.fitText(ctx, n.title, (PC.cw - 22) * k - (many ? 22 : 0));
        ctx.fillText(txt, x + r + 6, y + fs * .36);
        if (many && txt) { const tw = ctx.measureText(txt).width; ctx.fillStyle = C['mute']; ctx.font = `600 ${fs - 1}px ${F}`; ctx.fillText(` ×${L.copies[c.id]}`, x + r + 6 + tw, y + fs * .36); }
      } else if (this.pt > .85 && (isF || named.has(c.id))) late.push([n, x, y, isF]);
    }
    // "+N more": the box holds more tasks than it shows
    if (this.pt > .85) for (const m of L.mores) {
      const [x, y] = S(m.x + 4, m.y + PC.ch / 2);
      if (x > W || y > H || x < -PC.cw * k || y < -20) continue;
      ctx.globalAlpha = em ? .5 : 1; ctx.font = `600 ${fs}px ${F}`; ctx.fillStyle = C['acc']; ctx.textAlign = 'left';
      const tx = `+${m.g.more} more…`;
      if (!showAll) { ctx.lineWidth = 3.5; ctx.strokeStyle = C['bg']; ctx.strokeText(tx, x, y + fs * .36); }
      ctx.fillText(tx, x, y + fs * .36);
    }
    // zoomed out: only highlighted entities are named, on top of everything
    late.slice(0, 80).forEach(([n, x, y, isF]) => {
      ctx.globalAlpha = 1; ctx.font = `${isF ? 800 : 600} 12.5px ${F}`; ctx.textAlign = 'left';
      ctx.lineWidth = 4; ctx.strokeStyle = C['bg']; ctx.strokeText(n.title, x + r + 6, y + 4); ctx.fillStyle = C['ink']; ctx.fillText(n.title, x + r + 6, y + 4);
    });
    ctx.restore(); ctx.globalAlpha = 1;
  }

  private planeHit(x: number, y: number): { id?: string; b?: number; more?: Group } | null {
    const L = this.plan(); if (!L) return null;
    const lx = (x - this.tx) / this.k, ly = (y - this.ty) / this.k;
    const inCell = (c: { x: number; y: number }) => lx >= c.x && lx < c.x + PC.cw && ly >= c.y && ly < c.y + PC.ch;
    const zoomedOut = !!L.tp && this.k < .42;   // status bars: no single tasks to hit
    const c = zoomedOut ? undefined : L.cells.find(inCell);
    if (c) return { id: c.id };
    const m = zoomedOut ? undefined : L.mores.find(inCell);
    if (m) return { more: m.g };
    for (let i = L.boxes.length - 1; i >= 0; i--) { const b = L.boxes[i]; if (lx >= b.x && lx < b.x + b.w && ly >= b.y && ly < b.y + PC.head) return { b: i }; }
    return null;
  }

  /** Pans and zooms the plane so the entity can be read, if it is not already in view. */
  private planeTo(id: string) {
    const c = this.plan()?.by[id]; if (!c) return;
    const a = this.area(), x = this.tx + c[0].x * this.k, y = this.ty + c[0].y * this.k;
    if (x < a.x0 || y < a.y0 || x > a.x1 - 60 || y > a.y1 - 20 || this.k < .74) this.fit({ x: c[0].x - 260, y: c[0].y - 150, w: 520 + PC.cw, h: 300 }, false);
  }

  // ---------- drawing ----------

  private draw() {
    const cv = this.cvRef().nativeElement, ctx = cv.getContext('2d');
    const W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1;
    if (!ctx || !W || !H || !this.pos.size) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (this.pt === 1) { this.drawPlane(ctx, W, H); return; }
    const C = this.col, focus = this.store.focus(), hov = this.hovered();
    const cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), dist = 900;
    const Wv = W > 760 ? W - 270 : W, ox = Wv / 2;
    const F = dist * Math.min(.82 * H / 640, .86 * Wv / 500) * this.zoom, s0 = F / dist, oy = H / 2 + 14;
    const pr = (x: number, y: number, z: number): Pt => {
      const x1 = x * cyw - z * syw, z1 = x * syw + z * cyw, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, s = F / (dist + z2);
      return [ox + x1 * s, oy + y2 * s, z2, s];
    };
    ctx.lineJoin = 'round';
    const Rp = 252, layLit = hov ? null : this.lay();
    this.quads = []; this.labs = [];
    this.store.layers().forEach((name, l) => {
      const y = (l - this.lmid()) * this.SPL, cs = [[-Rp, -Rp], [Rp, -Rp], [Rp, Rp], [-Rp, Rp]].map(([x, z]) => pr(x, y, z));
      ctx.beginPath(); cs.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
      const on = layLit === l;
      ctx.globalAlpha = on ? .1 : .035; ctx.fillStyle = on ? C['acc'] : C['ink']; ctx.fill();
      ctx.globalAlpha = on ? .7 : .14; ctx.strokeStyle = on ? C['acc'] : C['ink']; ctx.lineWidth = on ? 1.5 : 1; ctx.stroke();
      const lp = cs.reduce((a, b) => b[0] < a[0] ? b : a);
      ctx.globalAlpha = .9; ctx.fillStyle = C['mute']; ctx.font = `13px ${this.font}`; ctx.textAlign = 'right';
      const tw = ctx.measureText(name).width, lx = Math.max(lp[0] - 8, tw + 8);
      ctx.fillText(name, lx, lp[1] + 4);
      this.quads[l] = cs; this.labs[l] = { x0: lx - tw - 6, x1: lx + 6, y0: lp[1] - 12, y1: lp[1] + 10 };
    });
    const PP = this.PP; PP.clear();
    this.pos.forEach((p, id) => PP.set(id, pr(p.x, p.y, p.z)));
    // the tasks layer: one pie per epic (or per project, for tasks with no epic), right below it
    const ru = this.ts.ru(), TLAY = this.tlay(), TP = this.TP; TP.clear();
    const tyl = (TLAY - this.lmid()) * this.SPL;
    ru?.tot.forEach((_, c) => { const p = this.pos.get(c); if (p) TP.set(c, pr(p.x, tyl, p.z)); });
    // the hovered entity, if any, takes over as the highlighted centre
    const cen = hov ?? focus, nb = this.store.adj.get(cen) ?? new Set<string>();
    // its links made of tasks: a person's epics (pies), an epic's people (dots)
    const ct = this.store.nodes.get(cen)?.type, tln = this.ts.taskLinks(cen), viaTile = ct === 'epic' || ct === 'project';
    const tLit = new Set(viaTile ? this.ts.contsOf(cen).filter(c => TP.has(c)) : tln.map(x => x.id)), tDot = new Set(viaTile ? tln.map(x => x.id) : []);
    ctx.globalAlpha = Math.min(.1, .1 * Math.sqrt(200 / Math.max(1, this.store.edges.length))); ctx.strokeStyle = C['ink']; ctx.lineWidth = 1; ctx.beginPath();
    const hi = [];
    for (const e of this.store.edges) {
      if (e.s === cen || e.d === cen) { hi.push(e); continue; }
      const a = PP.get(e.s)!, b = PP.get(e.d)!;
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();
    ctx.globalAlpha = .9; ctx.lineWidth = 1.6;
    for (const e of hi) {
      const o = e.s === cen ? e.d : e.s, a = PP.get(e.s)!, b = PP.get(e.d)!;
      ctx.strokeStyle = C[this.node(o).type]; ctx.setLineDash(e.c ? [4, 4] : []);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    ctx.setLineDash([]);
    // task links of the centre, thicker for more tasks
    ctx.strokeStyle = C['acc'];
    tln.slice(0, 60).forEach(({ id, v }) => {
      const a = viaTile ? TP.get(cen) ?? TP.get(this.ts.contsOf(cen).find(c => TP.has(c)) ?? '') ?? PP.get(cen) : PP.get(cen), b = viaTile ? PP.get(id) : TP.get(id);
      if (!a || !b) return;
      ctx.globalAlpha = .55; ctx.lineWidth = 1 + Math.min(3.5, Math.log2(vsum(v)) * .6);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    });
    const list: [string, Pt, boolean][] = [...[...PP.entries()].map(([id, p]) => [id, p, false] as [string, Pt, boolean]),
      ...[...TP.entries()].map(([id, p]) => [id, p, true] as [string, Pt, boolean])].sort((a, b) => b[1][2] - a[1][2]);
    const big: Record<string, number> = { dept: 5.5, product: 6.5, client: 5.5, project: 5.5 };
    // priority: hovered entity, then hovered layer, then search matches, then the selected entity
    const lay = hov ? null : this.lay(), mt = hov || lay !== null ? null : this.matchSet();
    const top: [{ title: string }, Pt, number, string][] = [];
    let tileLabels = 0;
    const dim = !!hov || lay !== null || !!mt;
    this.proj = [];
    const label = (n: { title: string }, p: Pt, r: number, font: string) => {
      ctx.globalAlpha = 1; ctx.font = `${font} ${this.font}`; ctx.textAlign = 'left';
      ctx.lineWidth = 4; ctx.strokeStyle = C['bg']; ctx.strokeText(n.title, p[0] + r + 5, p[1] + 4);
      ctx.fillStyle = C['ink']; ctx.fillText(n.title, p[0] + r + 5, p[1] + 4);
    };
    for (const [id, p, tile] of list) {
      if (tile) {
        // a ring sliced by status, sized by the number of tasks; a ring never reads as an entity's dot
        const v = ru!.tot.get(id)!, cnt = vsum(v), lit = lay === TLAY || tLit.has(id);
        const r = (3 + Math.sqrt(cnt) * .85) * p[3] / s0 * Math.sqrt(this.zoom);
        ctx.globalAlpha = lit ? 1 : dim || tLit.size ? .16 : .7;
        ctx.fillStyle = C['bg']; ctx.beginPath(); ctx.arc(p[0], p[1], r + 1.5, 0, 7); ctx.fill();
        let a0 = -Math.PI / 2;
        v.forEach((x, i) => { if (!x) return; const a1 = a0 + x / cnt * Math.PI * 2; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.arc(p[0], p[1], r, a0, a1); ctx.closePath(); ctx.fillStyle = C['s_' + CATS[i]]; ctx.fill(); a0 = a1; });
        ctx.fillStyle = C['bg']; ctx.beginPath(); ctx.arc(p[0], p[1], r * .42, 0, 7); ctx.fill();
        if (lit && lay !== TLAY) {
          ctx.globalAlpha = .8; ctx.strokeStyle = C['acc']; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0], p[1], r + 3, 0, 7); ctx.stroke();
          // a dashed stalk up to the epic it belongs to
          const e = PP.get(id);
          if (e) { ctx.globalAlpha = .4; ctx.setLineDash([2, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p[0], p[1] - r); ctx.lineTo(e[0], e[1]); ctx.stroke(); ctx.setLineDash([]); }
          // name the pie only when its epic is not named already
          if (!viaTile && !nb.has(id) && id !== cen && tileLabels++ < 30) top.push([{ title: `${this.node(id).title} · ${cnt}` }, p, r, '600 12.5px']);
        }
        this.proj.push({ id, x: p[0], y: p[1], r: Math.max(r, 4), tile: true });
        continue;
      }
      const n = this.node(id), isF = id === focus, isC = id === cen;
      const near = lay !== null ? this.pos.get(id)!.l === lay || isF : mt ? mt.has(id) || isF : nb.has(id) || tDot.has(id) || isF || isC;
      let r = (big[n.type] ?? 4) * 1.15 * p[3] / s0 * Math.sqrt(this.zoom);
      if (isF || isC) r *= 1.7;
      ctx.globalAlpha = near ? 1 : dim ? .2 : .42; ctx.fillStyle = C[n.type];
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill();
      if (isF || isC) { ctx.globalAlpha = .35; ctx.strokeStyle = C[n.type]; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(p[0], p[1], r + 4, 0, 7); ctx.stroke(); }
      this.proj.push({ id, x: p[0], y: p[1], r });
      // only highlighted entities get a name, drawn last so no dot covers it
      if (near) top.push([n, p, r, isC ? '800 15px' : isF ? '700 14px' : '600 13px']);
    }
    top.forEach(([n, p, r, f]) => label(n, p, r, f));
    // entering or leaving a plane: fade the stack out and fly the layer to the front
    if (this.pt > 0) { ctx.globalAlpha = Math.min(1, this.pt * 1.15); ctx.fillStyle = C['bg']; ctx.fillRect(0, 0, W, H); this.drawPlane(ctx, W, H); }
    ctx.globalAlpha = 1;
  }

  // ---------- input ----------

  protected pick(id: string) { this.auto = false; this.store.go(id); }
  protected pickInPlane(id: string) { this.store.go(id); this.planeTo(id); }

  private pickTile = false;
  /** An entity's dot, or a pie of the tasks layer (pies give way to dots nearby). */
  private pickAt(x: number, y: number): string | null {
    let best: string | null = null, bd = 1e9, tile = false;
    for (const p of this.proj) { const d = Math.hypot(p.x - x, p.y - y) + (p.tile ? 3 : 0); if (d < p.r + 7 && d < bd) { bd = d; best = p.id; tile = !!p.tile; } }
    this.pickTile = tile;
    return best;
  }

  private tileHint(id: string) {
    const v = this.ts.ru()?.tot.get(id); if (!v) return;
    const n = this.node(id);
    this.store.hint.set(`${n.title}${n.type === 'project' ? ' (no epic)' : ''}: ${vsum(v)} Jira tasks, ${this.ts.winText()} · ${scntTxt(v)}. Click to select, open the Jira tasks layer to see them.`);
  }

  private xy(e: MouseEvent) { const b = this.cvRef().nativeElement.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; }
  private labelAt(x: number, y: number) { return this.labs.findIndex(r => r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1); }

  protected down(e: PointerEvent) {
    this.cvRef().nativeElement.setPointerCapture(e.pointerId);
    if (this.store.plane() !== null) { this.pdrag = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty, moved: false }; this.anim = null; return; }
    this.drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, moved: false };
  }

  protected move(e: PointerEvent) {
    const cv = this.cvRef().nativeElement, [x, y] = this.xy(e);
    if (this.store.plane() !== null) {
      const pd = this.pdrag;
      if (pd) {
        const dx = e.clientX - pd.x, dy = e.clientY - pd.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) pd.moved = true;
        if (pd.moved) { this.tx = pd.tx + dx; this.ty = pd.ty + dy; }
        return;
      }
      const h = this.pt === 1 ? this.planeHit(x, y) : null, id = h?.id ?? null, hb = h?.b ?? null;
      if (id !== this.canvasHover || hb !== this.hb) { this.canvasHover = id; this.hb = hb; if (!this.q()) this.hint(id); }
      cv.style.cursor = h ? 'pointer' : 'grab';
      return;
    }
    const d = this.drag;
    if (d) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) { d.moved = true; this.auto = false; }
      this.yaw = d.yaw + dx * .006; this.pitch = Math.min(1.25, Math.max(.08, d.pitch + dy * .004));
    } else {
      const was = this.canvasHover;
      this.canvasHover = this.pickAt(x, y);
      if (this.canvasHover !== was) { if (this.canvasHover && this.pickTile) this.tileHint(this.canvasHover); else if (was) this.hint(); }
      cv.style.cursor = this.canvasHover || this.labelAt(x, y) >= 0 ? 'pointer' : '';
    }
  }

  protected up(e: PointerEvent) {
    const [x, y] = this.xy(e);
    if (this.store.plane() !== null) {
      const pd = this.pdrag; this.pdrag = null;
      if (!pd || pd.moved || this.pt < 1) return;
      const h = this.planeHit(x, y);
      if (h?.id && this.plan()?.tp) this.openTask(h.id);
      else if (h?.id) this.store.go(h.id);
      else if (h?.more) this.moreTasks(h.more);
      else if (h?.b !== undefined) { const b = this.plan()!.boxes[h.b]; this.fit(b, false); if (b.g.ent) this.store.go(b.g.ent); }
      return;
    }
    const d = this.drag; this.drag = null;
    if (!d || d.moved) return;
    const id = this.pickAt(x, y);
    if (id) { this.auto = false; this.store.go(id); return; }
    // a click on a layer's name brings that layer forward
    const l = this.labelAt(x, y);
    if (l >= 0) this.enterPlane(l);
  }

  protected leaveCanvas() {
    if (!this.drag && !this.pdrag) { this.canvasHover = null; this.hb = null; if (this.store.plane() !== null && !this.q()) this.hint(); }
  }

  protected dbl(e: MouseEvent) {
    const [x, y] = this.xy(e);
    const id = this.store.plane() !== null ? this.planeHit(x, y)?.id : this.pickAt(x, y);
    if (id && this.store.nodes.has(id)) { this.store.go(id); this.store.view.set('focus'); }
  }

  protected wheel(e: WheelEvent) {
    e.preventDefault();
    if (this.store.plane() !== null) {
      const [mx, my] = this.xy(e);
      const k = Math.min(Math.max(1.5, this.kfit * 1.6), Math.max(Math.min(.25, this.kfit) * .8, this.k * Math.exp(-e.deltaY * .0015)));
      this.anim = null; this.tx = mx - (mx - this.tx) * k / this.k; this.ty = my - (my - this.ty) * k / this.k; this.k = k;
      return;
    }
    this.zoom = Math.min(3, Math.max(.5, this.zoom * Math.exp(-e.deltaY * .0012)));
  }

  protected qKey(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      if (this.store.plane() !== null) { const m = this.planeMatch(); const id = m && [...m][0]; if (id) { if (this.plan()?.tp) this.openTask(id); else this.pickInPlane(id); } }
      else { const m = this.matches()[0]; if (m) this.pick(m.id); }
    } else if (e.key === 'Escape') this.q.set('');
  }

  @HostListener('document:keydown.escape', ['$event'])
  protected esc(e: Event) {
    if (this.store.plane() === null || this.store.browse() || (e.target as HTMLElement)?.id === 'lq') return;
    this.exitPlane();
  }
}
