import { AfterViewInit, Component, ElementRef, Injector, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NodeRef } from '../core/models';
import { GraphStore } from '../core/store';

interface P3 { x: number; y: number; z: number; l: number; }

/**
 * 3D layers: one horizontal plane per kind of entity, drawn on a 2D canvas with a hand-rolled projection
 * (no WebGL library: about 100 lines, starts instantly). The list on the right names every entity of a layer.
 */
@Component({
  selector: 'app-layers-view',
  host: { class: 'view' },
  template: `
    <canvas #cv id="c3" aria-label="3D layered graph"
      (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)"
      (pointerleave)="leaveCanvas()" (dblclick)="dbl($event)" (wheel)="wheel($event)"></canvas>
    <div id="lay" [class.q]="!!q()" (pointerleave)="hover.set(null); lay.set(null)">
      <input id="lq" type="search" placeholder="Find in layers…" autocomplete="off" aria-label="Find an entity in the layers"
             [value]="q()" (input)="q.set($any($event.target).value)" (keydown)="qKey($event)">
      <div id="lyl">
        @for (l of layerList(); track l.index) {
          <section class="ly" [class.open]="open() === l.index" (pointerenter)="lay.set(l.index)" (focusin)="lay.set(l.index)">
            <button class="lh" (click)="open.set(open() === l.index ? null : l.index)" [attr.aria-label]="l.name + ', ' + l.count + ' entities'">
              <span>{{ l.name }}</span><small>{{ l.count }}</small>
            </button>
            <ul>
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
    </div>
  `,
})
export class LayersView implements AfterViewInit, OnDestroy {
  protected store = inject(GraphStore);
  private injector = inject(Injector);
  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private cvRef = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');

  protected q = signal('');
  protected open = signal<number | null>(null);
  protected hover = signal<string | null>(null);
  protected lay = signal<number | null>(null);

  protected layerList = computed(() => {
    this.store.version();
    const byLayer = this.store.layers().map((name, index) => ({ name, index, items: [] as NodeRef[] }));
    this.store.nodes.forEach(n => byLayer[this.store.layer(n.type)]?.items.push(n));
    return byLayer.map(l => {
      const types = [...new Set(l.items.map(n => n.type))];
      return {
        name: l.name, index: l.index, count: l.items.length,
        groups: types.map(t => ({ type: t, name: this.store.typeName(t), items: l.items.filter(n => n.type === t).sort((a, b) => a.title.localeCompare(b.title)) })),
      };
    });
  });

  protected matches = computed(() => {
    const s = this.q().trim().toLowerCase();
    if (!s) return [];
    return [...this.store.nodes.values()]
      .filter(n => (n.title + ' ' + n.sub + ' ' + this.store.typeName(n.type)).toLowerCase().includes(s))
      .sort((a, b) => this.store.layer(a.type) - this.store.layer(b.type) || a.title.localeCompare(b.title));
  });
  private matchSet = computed(() => { const m = this.matches(); return m.length ? new Set(m.map(n => n.id)) : null; });

  private pos = new Map<string, P3>();
  private proj: { id: string; x: number; y: number; r: number }[] = [];
  private yaw = .7; private pitch = .5; private zoom = 1; private auto = true;
  private raf = 0;
  private drag: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
  private canvasHover: string | null = null;
  private col: Record<string, string> = {};
  private font = 'system-ui';
  private mo?: MutationObserver;
  private readonly SP = 92;

  ngAfterViewInit() {
    effect(() => { this.store.version(); this.layout(); }, { injector: this.injector });
    this.readColours();
    this.mo = new MutationObserver(() => this.readColours());
    this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', this.readColours);
    this.store.hint.set('One layer per entity type. Hover a layer in the list to name all its entities, or a dot to name everything linked to it. Drag to orbit, scroll to zoom, double-click to open in Focus.');
    const loop = () => {
      if (this.auto && !this.hovered()) this.yaw += .0018;
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.raf);
    this.mo?.disconnect();
    matchMedia('(prefers-color-scheme: dark)').removeEventListener('change', this.readColours);
  }

  private hovered() { return this.hover() ?? this.canvasHover; }

  private readColours = () => {
    const probe = document.createElement('span');
    this.host.append(probe);
    const c = (v: string) => { probe.style.color = v; return getComputedStyle(probe).color; };
    Object.keys(this.store.meta()?.types ?? {}).forEach(t => this.col[t] = c(`var(--t-${t})`));
    this.col['ink'] = c('var(--ink)'); this.col['mute'] = c('var(--mute)'); this.col['bg'] = c('var(--bg)'); this.col['acc'] = c('var(--acc)');
    this.font = getComputedStyle(document.documentElement).getPropertyValue('--f').trim() || 'system-ui';
    probe.remove();
  };

  /** Spread each layer's entities on its plane: repulsion within a layer, springs along links, a seeded start. */
  private layout() {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const R = 230, by = new Map<number, string[]>();
    this.store.nodes.forEach(n => { const l = this.store.layer(n.type); (by.get(l) ?? by.set(l, []).get(l)!).push(n.id); });
    this.pos.clear();
    by.forEach((ids, l) => ids.forEach((id, i) => {
      const a = i / ids.length * Math.PI * 2, r = R * (.35 + rnd() * .55);
      this.pos.set(id, { x: Math.cos(a) * r, z: Math.sin(a) * r, y: (l - 2.5) * this.SP, l });
    }));
    const ids = [...this.pos.keys()], P = this.pos;
    const iters = ids.length > 2000 ? 60 : 320;
    for (let it = 0; it < iters; it++) {
      const cool = 1 - it / iters, d = new Map<string, { x: number; z: number }>();
      ids.forEach(id => d.set(id, { x: 0, z: 0 }));
      by.forEach(lids => {
        for (let i = 0; i < lids.length; i++) for (let j = i + 1; j < lids.length; j++) {
          const a = P.get(lids[i])!, b = P.get(lids[j])!, dx = a.x - b.x, dz = a.z - b.z, d2 = dx * dx + dz * dz + 1, f = 2600 / d2;
          const da = d.get(lids[i])!, db = d.get(lids[j])!;
          da.x += dx * f; da.z += dz * f; db.x -= dx * f; db.z -= dz * f;
        }
      });
      this.store.edges.forEach(e => {
        const a = P.get(e.s)!, b = P.get(e.d)!, dx = b.x - a.x, dz = b.z - a.z, da = d.get(e.s)!, db = d.get(e.d)!;
        da.x += dx * .015; da.z += dz * .015; db.x -= dx * .015; db.z -= dz * .015;
      });
      ids.forEach(id => {
        const p = P.get(id)!, v = d.get(id)!;
        v.x -= p.x * .004; v.z -= p.z * .004;
        const m = Math.hypot(v.x, v.z), cap = 14 * cool + .5;
        if (m > cap) { v.x *= cap / m; v.z *= cap / m; }
        p.x += v.x; p.z += v.z;
        const r = Math.hypot(p.x, p.z); if (r > R) { p.x *= R / r; p.z *= R / r; }
      });
    }
  }

  private draw() {
    const cv = this.cvRef().nativeElement, ctx = cv.getContext('2d');
    const W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1;
    if (!ctx || !W || !H || !this.pos.size) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const C = this.col, focus = this.store.focus(), hov = this.hovered();
    const cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), dist = 900;
    const Wv = W > 760 ? W - 270 : W, ox = Wv / 2;
    const F = dist * Math.min(.82 * H / 640, .86 * Wv / 500) * this.zoom, s0 = F / dist, oy = H / 2 + 14;
    const pr = (x: number, y: number, z: number): [number, number, number, number] => {
      const x1 = x * cyw - z * syw, z1 = x * syw + z * cyw, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, s = F / (dist + z2);
      return [ox + x1 * s, oy + y2 * s, z2, s];
    };
    ctx.lineJoin = 'round';
    const Rp = 252, layLit = hov ? null : this.lay();
    this.store.layers().forEach((name, l) => {
      const y = (l - 2.5) * this.SP, cs = [[-Rp, -Rp], [Rp, -Rp], [Rp, Rp], [-Rp, Rp]].map(([x, z]) => pr(x, y, z));
      ctx.beginPath(); cs.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
      const on = layLit === l;
      ctx.globalAlpha = on ? .1 : .035; ctx.fillStyle = on ? C['acc'] : C['ink']; ctx.fill();
      ctx.globalAlpha = on ? .7 : .14; ctx.strokeStyle = on ? C['acc'] : C['ink']; ctx.lineWidth = on ? 1.5 : 1; ctx.stroke();
      const lp = cs.reduce((a, b) => b[0] < a[0] ? b : a);
      ctx.globalAlpha = .9; ctx.fillStyle = C['mute']; ctx.font = `13px ${this.font}`; ctx.textAlign = 'right';
      ctx.fillText(name, Math.max(lp[0] - 8, ctx.measureText(name).width + 8), lp[1] + 4);
    });
    const PP = new Map<string, [number, number, number, number]>();
    this.pos.forEach((p, id) => PP.set(id, pr(p.x, p.y, p.z)));
    // the hovered entity, if any, takes over as the highlighted centre
    const cen = hov ?? focus, nb = this.store.adj.get(cen) ?? new Set<string>();
    ctx.globalAlpha = .1; ctx.strokeStyle = C['ink']; ctx.lineWidth = 1; ctx.beginPath();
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
      ctx.strokeStyle = C[this.store.nodes.get(o)!.type]; ctx.setLineDash(e.c ? [4, 4] : []);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    ctx.setLineDash([]);
    const list = [...PP.entries()].sort((a, b) => b[1][2] - a[1][2]);
    const big: Record<string, number> = { dept: 5.5, product: 6.5, client: 5.5, project: 5.5 };
    // priority: hovered entity, then hovered layer, then search matches, then the selected entity
    const lay = hov ? null : this.lay(), mt = hov || lay !== null ? null : this.matchSet();
    const top: [NodeRef, [number, number, number, number], number, string][] = [];
    const dim = !!hov || lay !== null || !!mt;
    this.proj = [];
    const label = (n: NodeRef, p: [number, number, number, number], r: number, font: string) => {
      ctx.globalAlpha = 1; ctx.font = `${font} ${this.font}`; ctx.textAlign = 'left';
      ctx.lineWidth = 4; ctx.strokeStyle = C['bg']; ctx.strokeText(n.title, p[0] + r + 5, p[1] + 4);
      ctx.fillStyle = C['ink']; ctx.fillText(n.title, p[0] + r + 5, p[1] + 4);
    };
    for (const [id, p] of list) {
      const n = this.store.nodes.get(id)!, isF = id === focus, isC = id === cen;
      const near = lay !== null ? this.pos.get(id)!.l === lay || isF : mt ? mt.has(id) || isF : nb.has(id) || isF || isC;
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
    ctx.globalAlpha = 1;
  }

  protected pick(id: string) { this.auto = false; this.store.go(id); }

  private pickAt(x: number, y: number): string | null {
    let best: string | null = null, bd = 1e9;
    for (const p of this.proj) { const d = Math.hypot(p.x - x, p.y - y); if (d < p.r + 7 && d < bd) { bd = d; best = p.id; } }
    return best;
  }

  private at(e: MouseEvent) { const b = this.cvRef().nativeElement.getBoundingClientRect(); return this.pickAt(e.clientX - b.left, e.clientY - b.top); }

  protected down(e: PointerEvent) {
    this.cvRef().nativeElement.setPointerCapture(e.pointerId);
    this.drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, moved: false };
  }

  protected move(e: PointerEvent) {
    const d = this.drag;
    if (d) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) { d.moved = true; this.auto = false; }
      this.yaw = d.yaw + dx * .006; this.pitch = Math.min(1.25, Math.max(.08, d.pitch + dy * .004));
    } else {
      this.canvasHover = this.at(e);
      this.cvRef().nativeElement.style.cursor = this.canvasHover ? 'pointer' : '';
    }
  }

  protected up(e: PointerEvent) {
    const d = this.drag; this.drag = null;
    if (!d || d.moved) return;
    const id = this.at(e);
    if (id) { this.auto = false; this.store.go(id); }
  }

  protected leaveCanvas() { if (!this.drag) this.canvasHover = null; }

  protected dbl(e: MouseEvent) { const id = this.at(e); if (id) { this.store.go(id); this.store.view.set('focus'); } }

  protected wheel(e: WheelEvent) { e.preventDefault(); this.zoom = Math.min(3, Math.max(.5, this.zoom * Math.exp(-e.deltaY * .0012))); }

  protected qKey(e: KeyboardEvent) {
    if (e.key === 'Enter') { const m = this.matches()[0]; if (m) this.pick(m.id); }
    else if (e.key === 'Escape') this.q.set('');
  }
}
