import { AfterViewInit, Component, ElementRef, Injector, OnDestroy, effect, inject, untracked, viewChild } from '@angular/core';
import { Api } from '../core/api';
import { esc, svgIcon } from '../core/icons';
import { Plex, V5 } from '../core/models';
import { TaskStore, vsum } from '../core/tasks';
import { GraphStore } from '../core/store';

type Role = 'focus' | 'par' | 'ch' | 'jump' | 'sib';
interface Item { id: string; x: number; y: number; r: Role; t?: string; c?: number; }
interface Rec {
  el: HTMLElement; x: number; y: number; o: number; w: number; h: number;
  sx: number; sy: number; so: number; tx: number; ty: number; to: number;
  role: Role; et?: string; ec?: number; leave: boolean;
}

/**
 * TheBrain-style focus view: parents above, children below, related on the left, siblings on the right.
 * Cards are plain DOM nodes moved by one requestAnimationFrame tween, so a refocus animates at 60 fps.
 */
@Component({
  selector: 'app-focus-view',
  host: { class: 'view' },
  template: `
    <svg #edges id="edges" aria-hidden="true"></svg>
    <svg #peekE id="peekE" aria-hidden="true"></svg>
    <div #labels id="labels" aria-hidden="true"></div>
    <div #nodes id="nodes"></div>
    <div #peekN id="peekN"></div>
  `,
})
export class FocusView implements AfterViewInit, OnDestroy {
  private store = inject(GraphStore);
  private ts = inject(TaskStore);
  /** Tasks tying each entity to the centre, by status: counts on cards and thicker lines. */
  private tlm = new Map<string, V5>();
  private raw: Plex | null = null;
  private api = inject(Api);
  private injector = inject(Injector);
  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private edgesRef = viewChild.required<ElementRef<SVGSVGElement>>('edges');
  private labelsRef = viewChild.required<ElementRef<HTMLElement>>('labels');
  private nodesRef = viewChild.required<ElementRef<HTMLElement>>('nodes');
  private peekNRef = viewChild.required<ElementRef<HTMLElement>>('peekN');
  private peekERef = viewChild.required<ElementRef<SVGSVGElement>>('peekE');

  private recs = new Map<string, Rec>();
  private plex: Plex | null = null;
  private anim = 0;
  private hov: string | null = null;
  private peekId: string | null = null;
  private pkT = 0;
  private pkC = 0;
  private ro?: ResizeObserver;
  private rzT = 0;
  private reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private seq = 0;

  ngAfterViewInit() {
    effect(() => {
      const f = this.store.focus();
      this.store.version();
      if (this.store.ready() && f) untracked(() => this.load(f));
    }, { injector: this.injector });
    effect(() => { this.store.adv(); untracked(() => this.drawEdges()); }, { injector: this.injector });
    // the header's task filters change the task links, not the entity links
    effect(() => { this.ts.ru(); this.ts.role(); untracked(() => { if (this.raw) { this.plex = this.withTasks(this.raw); this.render(true); } }); }, { injector: this.injector });
    this.ro = new ResizeObserver(() => { clearTimeout(this.rzT); this.rzT = window.setTimeout(() => this.render(true), 60); });
    this.ro.observe(this.host);
    this.bind();
    this.store.hint.set('Click any entity to bring it to the centre. Hover a card, or tap its +N badge, to peek at its other links.');
  }

  ngOnDestroy() {
    this.ro?.disconnect();
    cancelAnimationFrame(this.anim);
    clearTimeout(this.pkT); clearTimeout(this.pkC); clearTimeout(this.rzT);
  }

  private async load(id: string) {
    const n = ++this.seq;
    const p = await this.api.plex(id);
    if (n !== this.seq) return;              // a newer focus won
    this.raw = p;
    this.plex = this.withTasks(p);
    this.render(false);
  }

  /** Links made of tasks: every card tied to the centre by tasks gets a count; those not linked otherwise form a group. */
  private withTasks(p: Plex): Plex {
    const tl = this.ts.taskLinks(p.focus);
    this.tlm = new Map(tl.map(x => [x.id, x.v]));
    const seen = new Set([p.focus, ...p.parents, ...p.children, ...p.siblings, ...p.groups.flatMap(g => g.items.map(i => i.id))]);
    const extra = tl.filter(x => !seen.has(x.id) && this.store.nodes.has(x.id));
    if (!extra.length) return p;
    const type = this.store.nodes.get(p.focus)?.type ?? '';
    return { ...p, groups: [...p.groups, { label: this.ts.linkLabel(type), items: extra.map(x => ({ id: x.id, t: 'tasks', c: 0 })) }] };
  }

  // ---------- layout ----------

  private layout(p: Plex, W: number, H: number) {
    const out: Item[] = [], lab: { t: string; x: number; y: number }[] = [];
    const narrow = W < 640, cx = W / 2, cy = H / 2, nw = W < 640 ? 112 : Math.min(176, Math.max(120, W * .13));
    const lx = narrow ? W * .2 : Math.max(118, nw + 20, W * .16);
    out.push({ id: p.focus, x: cx, y: cy, r: 'focus' });
    const deg = (a: string, b: string) => (this.store.adj.get(b)?.size ?? 0) - (this.store.adj.get(a)?.size ?? 0);
    const aw = narrow ? W * .5 : Math.max(W * .42, W - 2 * lx - 220), slot = narrow ? 118 : 168, per = Math.max(1, Math.floor(aw / slot)), rh = 46;
    // busy entities: keep what fits, most-linked first; the details panel lists everything
    const fitRows = (ids: string[], rows: number) => ids.length <= per * rows ? ids : [...ids].sort(deg).slice(0, per * rows);
    const chRows = Math.max(1, Math.floor((H - 64 - (cy + 74)) / rh) + 1);
    const row = (ids: string[], y0: number, dir: number, r: Role) => ids.forEach((id, i) => {
      const ri = Math.floor(i / per), inRow = Math.min(per, ids.length - ri * per), k = i % per;
      const sp = Math.min(slot * 1.1, aw / Math.max(inRow - 1, 1));
      out.push({ id, x: cx + (k - (inRow - 1) / 2) * sp, y: y0 + dir * ri * rh, r });
    });
    const pa = fitRows(p.parents, 2), chs = fitRows(p.children, chRows);
    const pr = Math.ceil(pa.length / per), cr = Math.ceil(chs.length / per), cy0 = Math.min(H * .8, H - 64 - (cr - 1) * rh);
    row(pa, Math.max(H * .17, 64 + (pr - 1) * rh), -1, 'par');
    row(chs, cy0, 1, 'ch');
    if (pa.length < p.parents.length) lab.push({ t: `Parents · ${pa.length} of ${p.parents.length}`, x: cx, y: 50 });
    if (chs.length < p.children.length) lab.push({ t: `Children · ${chs.length} of ${p.children.length}`, x: cx, y: cy0 - 30 });
    type ColItem = { label: string } | { id: string; r: Role; t?: string; c?: number };
    const col = (items: ColItem[], x: number, depth: number) => {
      const c = items.length; if (!c) return;
      const top = 64, bot = H - 40;
      const step = Math.min(44, (bot - top) / Math.max(c - 1, 1));
      if (step < 34 && !narrow && !depth) {
        const h = Math.ceil(c / 2), dx = Math.max(W * .066, nw / 2 + 8);
        col(items.slice(0, h), x - dx, 1); col(items.slice(h), x + dx, 1);
        return;
      }
      const y0 = Math.max(top, (top + bot) / 2 - (c - 1) * step / 2);
      items.forEach((it, i) => {
        const y = y0 + i * step;
        if ('label' in it) lab.push({ t: it.label, x, y }); else out.push({ ...it, x, y });
      });
    };
    const left: ColItem[] = [];
    // what fits in the left columns; every group keeps at least two, the rest is shared out by size
    const cap = (narrow ? 1 : 2) * (Math.floor((H - 104) / 34) + 1) - p.groups.length;
    const total = p.groups.reduce((a, g) => a + g.items.length, 0), quota = new Map<string, number>();
    if (total > cap) {
      let room = cap;
      p.groups.forEach(g => { const q = Math.min(g.items.length, 2); quota.set(g.label, q); room -= q; });
      const rest = p.groups.reduce((a, g) => a + g.items.length - quota.get(g.label)!, 0);
      p.groups.forEach(g => { const v = g.items.length - quota.get(g.label)!; quota.set(g.label, quota.get(g.label)! + Math.min(v, Math.floor(Math.max(0, room) * v / Math.max(rest, 1)))); });
    }
    p.groups.forEach(g => {
      const q = quota.get(g.label) ?? g.items.length;
      const by = g.items[0]?.t === 'tasks' ? (a: { id: string }, b: { id: string }) => vsum(this.tlm.get(b.id)!) - vsum(this.tlm.get(a.id)!) : (a: { id: string }, b: { id: string }) => deg(a.id, b.id);
      const keep = q < g.items.length ? [...g.items].sort(by).slice(0, q) : g.items;
      left.push({ label: q < g.items.length ? `${g.label} · ${q} of ${g.items.length}` : `${g.label} · ${g.items.length}` });
      keep.forEach(l => left.push({ id: l.id, r: 'jump', t: l.t, c: l.c }));
    });
    col(left, lx, 0);
    const st = p.siblingTotal ?? p.siblings.length;
    col(p.siblings.length ? [{ label: st > p.siblings.length ? `Siblings · ${p.siblings.length} of ${st}` : 'Siblings' }, ...p.siblings.map(id => ({ id, r: 'sib' as Role }))] : [], W - lx, 0);
    return { out, lab };
  }

  private nodeHTML(id: string) {
    const n = this.store.nodes.get(id)!;
    return `<span class="ic">${svgIcon(n.type)}</span><span class="tx"><span class="l">${esc(n.title)}</span><small>${esc(this.store.typeName(n.type) === n.sub || !n.sub ? this.store.typeName(n.type) : this.store.typeName(n.type) + ' · ' + n.sub)}</small></span><span class="bd" title="Show its other links"></span><span class="tk"></span>`;
  }

  private render(instant: boolean) {
    const p = this.plex;
    const W = this.host.clientWidth, H = this.host.clientHeight;
    if (!p || !W || !H || !this.store.nodes.has(p.focus)) return;
    this.host.style.setProperty('--nw', (W < 640 ? 112 : Math.min(176, Math.max(120, W * .13))) + 'px');
    const { out, lab } = this.layout(p, W, H);
    this.closePeek();
    const shown = new Set(out.map(o => o.id));
    const nodesEl = this.nodesRef().nativeElement;
    const o = this.recs.get(p.focus) ?? { x: W / 2, y: H / 2 };
    const ox = o.x, oy = o.y;
    this.recs.forEach(r => r.leave = true);
    for (const it of out) {
      if (!this.store.nodes.has(it.id)) continue;
      let r = this.recs.get(it.id);
      if (!r) {
        const el = document.createElement('button');
        el.className = 'n t-' + this.store.nodes.get(it.id)!.type;
        el.dataset['id'] = it.id;
        el.title = this.store.title(it.id);
        el.innerHTML = this.nodeHTML(it.id);
        nodesEl.append(el);
        r = { el, x: ox, y: oy, o: 0, w: 0, h: 0, sx: 0, sy: 0, so: 0, tx: 0, ty: 0, to: 0, role: it.r, leave: false };
        this.recs.set(it.id, r);
      }
      Object.assign(r, { leave: false, role: it.r, et: it.t, ec: it.c, sx: r.x, sy: r.y, so: r.o, tx: it.x, ty: it.y, to: 1 });
      r.el.classList.toggle('focus', it.r === 'focus');
      r.el.classList.remove('out'); r.el.tabIndex = 0;
    }
    this.recs.forEach(r => {
      if (r.leave) { Object.assign(r, { sx: r.x, sy: r.y, so: r.o, tx: r.x, ty: r.y, to: 0 }); r.el.classList.add('out'); r.el.tabIndex = -1; }
    });
    // +N badge: links of each card that are not on screen
    this.recs.forEach((r, id) => {
      if (r.leave || id === p.focus) return;
      const k = [...(this.store.adj.get(id) ?? [])].filter(x => !shown.has(x)).length;
      (r.el.querySelector('.bd') as HTMLElement).textContent = k ? '+' + k : '';
    });
    // task count pill: how many tasks tie the card to the centre; red when some are blocked
    const ftype = this.store.nodes.get(p.focus)!.type;
    this.recs.forEach((r, id) => {
      if (r.leave) return;
      const v = id !== p.focus ? this.tlm.get(id) : undefined, tk = r.el.querySelector('.tk') as HTMLElement;
      tk.textContent = v ? String(vsum(v)) : ''; tk.classList.toggle('b', !!v && v[3] > 0); tk.title = v ? this.ts.linkTitle(ftype, v) : '';
    });
    this.recs.forEach(r => { r.w = r.el.offsetWidth; r.h = r.el.offsetHeight; });
    this.labelsRef().nativeElement.innerHTML = lab.map(l =>
      `<div class="gl" style="transform:translate(${l.x}px,${l.y}px) translate(-50%,-50%)">${esc(l.t)}</div>`).join('');
    const dur = instant || this.reduce ? 0 : 360, t0 = performance.now();
    cancelAnimationFrame(this.anim);
    const step = (now: number) => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - (1 - k) ** 3;
      this.recs.forEach(r => {
        r.x = r.sx + (r.tx - r.sx) * e; r.y = r.sy + (r.ty - r.sy) * e; r.o = r.so + (r.to - r.so) * e;
        r.el.style.transform = `translate(${r.x.toFixed(1)}px,${r.y.toFixed(1)}px) translate(-50%,-50%)`;
        r.el.style.opacity = r.o.toFixed(3);
      });
      this.drawEdges();
      if (k < 1) this.anim = requestAnimationFrame(step);
      else this.recs.forEach((r, id) => { if (r.leave) { r.el.remove(); this.recs.delete(id); } });
    };
    step(t0);
  }

  // ---------- links ----------

  private edgePath(r: Rec, f: Rec) {
    let x0: number, y0: number, x1: number, y1: number, vert = false;
    if (r.role === 'par') { x0 = f.x; y0 = f.y - f.h / 2; x1 = r.x; y1 = r.y + r.h / 2; vert = true; }
    else if (r.role === 'ch') { x0 = f.x; y0 = f.y + f.h / 2; x1 = r.x; y1 = r.y - r.h / 2; vert = true; }
    else if (r.role === 'jump') { x0 = f.x - f.w / 2; y0 = f.y; x1 = r.x + r.w / 2; y1 = r.y; }
    else { x0 = f.x + f.w / 2; y0 = f.y; x1 = r.x - r.w / 2; y1 = r.y; }
    const m = vert ? (y0 + y1) / 2 : (x0 + x1) / 2, q = (v: number) => v.toFixed(1);
    return vert
      ? `M${q(x0)} ${q(y0)}C${q(x0)} ${q(m)} ${q(x1)} ${q(m)} ${q(x1)} ${q(y1)}`
      : `M${q(x0)} ${q(y0)}C${q(m)} ${q(y0)} ${q(m)} ${q(y1)} ${q(x1)} ${q(y1)}`;
  }

  private drawEdges() {
    const focus = this.plex?.focus;
    const f = focus ? this.recs.get(focus) : undefined;
    if (!f || !focus) return;
    let s = '';
    if (this.store.adv()) {
      for (const e of this.store.edges) {
        if (e.s === focus || e.d === focus) continue;
        const a = this.recs.get(e.s), b = this.recs.get(e.d);
        if (!a || !b || a.leave || b.leave) continue;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y;
        const hl = this.hov && (e.s === this.hov || e.d === this.hov) ? ' hl' : '';
        s += `<path class="x${e.c ? ' inf' : ''}${hl}" d="M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${(mx - dy * .18).toFixed(1)} ${(my + dx * .18).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}" style="opacity:${Math.min(a.o, b.o).toFixed(2)}"/>`;
      }
    }
    this.recs.forEach((r, id) => {
      if (id === focus || r.leave) return;
      const cls = (r.role === 'sib' ? 'sib' : '') + (r.ec ? ' inf' : '') + (this.hov === id ? ' hl' : ''), v = this.tlm.get(id);
      // the more tasks behind a link, the thicker it is
      const sw = v ? `;stroke-width:${(1.8 + Math.min(4.5, Math.log2(vsum(v)) * .8)).toFixed(1)}px` : '';
      s += `<path class="${cls}" d="${this.edgePath(r, f)}" style="--c:var(--t-${this.store.nodes.get(id)!.type});opacity:${r.o.toFixed(2)}${sw}"/>`;
    });
    this.edgesRef().nativeElement.innerHTML = s;
  }

  // ---------- peek: fan out a card's other links without refocusing ----------

  private closePeek() {
    clearTimeout(this.pkC);
    if (!this.peekId) return;
    this.peekId = null;
    this.peekNRef().nativeElement.innerHTML = '';
    this.peekERef().nativeElement.innerHTML = '';
    this.host.classList.remove('peeking');
    this.nodesRef().nativeElement.querySelectorAll('.pkon').forEach(x => x.classList.remove('pkon'));
    this.hov = null; this.drawEdges();
  }

  private peek(id: string) {
    clearTimeout(this.pkC);
    const focus = this.plex?.focus;
    const r = this.recs.get(id), f = focus ? this.recs.get(focus) : undefined;
    if (!r || r.leave || !f || id === focus) return;
    const ids = [...(this.store.adj.get(id) ?? [])].filter(x => !this.recs.has(x) || this.recs.get(x)!.leave);
    if (!ids.length) { this.closePeek(); return; }
    this.closePeek(); this.peekId = id;
    const W = this.host.clientWidth, H = this.host.clientHeight, MAX = 10;
    const show = ids.length > MAX ? ids.slice(0, MAX - 1) : ids, more = ids.length - show.length, n = show.length + (more ? 1 : 0);
    const a0 = Math.atan2(r.y - f.y, r.x - f.x), m0 = n > 6 ? Math.ceil(n / 2) : n, pos: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const ring = i < m0 ? 0 : 1, k = ring ? i - m0 : i, m = ring ? n - m0 : m0;
      const span = Math.min(Math.PI * 1.15, m * .45), R = ring ? 175 : 108;
      const a = a0 + (m > 1 ? (k / (m - 1) - .5) * span : 0) + (ring ? .18 : 0);
      pos.push([Math.min(W - 80, Math.max(80, r.x + Math.cos(a) * R)), Math.min(H - 24, Math.max(24, r.y + Math.sin(a) * R))]);
    }
    const tr = (p: [number, number]) => `transform:translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-50%)`;
    this.peekNRef().nativeElement.innerHTML = show.map((c, i) => {
      const nd = this.store.nodes.get(c)!;
      return `<button class="n pk t-${nd.type}" data-id="${esc(c)}" title="${esc(nd.title)}" style="${tr(pos[i])};animation-delay:${i * 18}ms"><span class="ic">${svgIcon(nd.type)}</span><span class="tx"><span class="l">${esc(nd.title)}</span><small>${esc(this.store.rel(id, c))}</small></span></button>`;
    }).join('') + (more ? `<button class="n pk more" data-more="${esc(id)}" style="${tr(pos[n - 1])}">+${more} more · open</button>` : '');
    this.peekERef().nativeElement.innerHTML = pos.map((p, i) =>
      `<path class="t-${i < show.length ? this.store.nodes.get(show[i])!.type : this.store.nodes.get(id)!.type}" d="M${r.x.toFixed(1)} ${r.y.toFixed(1)}L${p[0].toFixed(1)} ${p[1].toFixed(1)}"/>`).join('');
    // keep every peek card fully inside the stage, now that its real width is known
    this.peekNRef().nativeElement.querySelectorAll<HTMLElement>('.pk').forEach((el, i) => {
      const hw = el.offsetWidth / 2 + 8, p = pos[i];
      p[0] = Math.min(W - hw, Math.max(hw, p[0]));
      el.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-50%)`;
    });
    this.peekERef().nativeElement.innerHTML = pos.map((p, i) =>
      `<path class="t-${i < show.length ? this.store.nodes.get(show[i])!.type : this.store.nodes.get(id)!.type}" d="M${r.x.toFixed(1)} ${r.y.toFixed(1)}L${p[0].toFixed(1)} ${p[1].toFixed(1)}"/>`).join('');
    this.host.classList.add('peeking'); r.el.classList.add('pkon'); f.el.classList.add('pkon');
    this.hov = id; this.drawEdges();
  }

  // ---------- events ----------

  private bind() {
    const nodesEl = this.nodesRef().nativeElement, peekN = this.peekNRef().nativeElement;
    const card = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('.n');
    nodesEl.addEventListener('click', e => {
      const b = card(e); if (!b) return;
      const id = b.dataset['id']!;
      if ((e.target as HTMLElement).closest('.bd')) { clearTimeout(this.pkT); this.peek(id); return; }
      if (id !== this.plex?.focus) this.store.go(id);
    });
    nodesEl.addEventListener('pointerover', e => {
      const b = card(e), id = b?.dataset['id'] ?? null;
      if (id !== this.hov) { this.hov = id; this.drawEdges(); }
      clearTimeout(this.pkC); clearTimeout(this.pkT);
      if (id) this.api.plex(id);   // prefetch: the click that follows switches without waiting
      if (id && id !== this.plex?.focus && id !== this.peekId && !b!.classList.contains('out'))
        this.pkT = window.setTimeout(() => this.peek(id), 260);
    });
    nodesEl.addEventListener('pointerleave', () => {
      clearTimeout(this.pkT);
      this.pkC = window.setTimeout(() => this.closePeek(), 300);
      if (!this.peekId) { this.hov = null; this.drawEdges(); }
    });
    nodesEl.addEventListener('focusin', e => { const b = card(e); if (b && b.dataset['id'] !== this.plex?.focus) this.peek(b.dataset['id']!); });
    peekN.addEventListener('pointerover', e => {
      clearTimeout(this.pkC); clearTimeout(this.pkT);
      const id = card(e)?.dataset['id']; if (id) this.api.plex(id);
    });
    peekN.addEventListener('pointerout', e => {
      const t = e.relatedTarget as HTMLElement | null;
      if (!(t?.closest?.('#peekN .n') || t?.closest?.('#nodes .n'))) this.pkC = window.setTimeout(() => this.closePeek(), 300);
    });
    peekN.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-id],[data-more]');
      if (b) this.store.go(b.dataset['id'] ?? b.dataset['more']!);
    });
  }
}
