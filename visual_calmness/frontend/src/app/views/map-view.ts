import { AfterViewInit, Component, ElementRef, Injector, OnDestroy, effect, inject, untracked, viewChild } from '@angular/core';
import { Api } from '../core/api';
import { esc, svgIcon } from '../core/icons';
import { Around, Column, Link, Route } from '../core/models';
import { GraphStore } from '../core/store';
import { SearchBox } from '../shared/search-box';

type Data = { pm: false; cols: Column[]; links: Link[]; dist: Record<string, number>; hint: string }
  | { pm: true; cols: Column[]; links: Route['links']; hint: string; none: boolean };

/** Map: entities in columns by layer around the focus, or the shortest routes from the focus to a target. */
@Component({
  selector: 'app-map-view',
  host: { class: 'view' },
  imports: [SearchBox],
  template: `
    <div id="map" #map>
      <div id="mapbar">
        @if (!store.routeActive()) {
          <div class="seg" role="group" aria-label="Depth">
            <button [attr.aria-pressed]="store.mapMode() === 1" (click)="store.mapMode.set(1)">Direct links</button>
            <button [attr.aria-pressed]="store.mapMode() === 2" (click)="store.mapMode.set(2)">Two steps</button>
          </div>
        }
        <app-search-box placeholder="How is it connected to…" label="Find connection to another entity" (picked)="target($event)" />
        <button class="bt" (click)="store.browse.set('route')">Pick from list</button>
        @if (store.routeActive()) { <button class="bt" (click)="store.routeTarget.set(null)">Clear route</button> }
      </div>
      <div id="mapsc" #sc><div id="mapin" #inn><svg id="medges" #sv aria-hidden="true"></svg><div id="mnodes" #nd></div></div></div>
    </div>
  `,
})
export class MapView implements AfterViewInit, OnDestroy {
  protected store = inject(GraphStore);
  private api = inject(Api);
  private injector = inject(Injector);
  private mapRef = viewChild.required<ElementRef<HTMLElement>>('map');
  private scRef = viewChild.required<ElementRef<HTMLElement>>('sc');
  private innRef = viewChild.required<ElementRef<HTMLElement>>('inn');
  private svRef = viewChild.required<ElementRef<SVGSVGElement>>('sv');
  private ndRef = viewChild.required<ElementRef<HTMLElement>>('nd');
  private data: Data | null = null;
  private seq = 0;
  private ro?: ResizeObserver;
  private rzT = 0;

  ngAfterViewInit() {
    effect(() => {
      const f = this.store.focus(), mode = this.store.mapMode(), t = this.store.routeTarget(), route = this.store.routeActive();
      this.store.version();
      if (this.store.ready() && f) untracked(() => this.load(f, mode, route ? t : null));
    }, { injector: this.injector });
    this.ro = new ResizeObserver(() => { clearTimeout(this.rzT); this.rzT = window.setTimeout(() => this.render(), 60); });
    this.ro.observe(this.scRef().nativeElement);
    this.bind();
  }

  ngOnDestroy() { this.ro?.disconnect(); clearTimeout(this.rzT); }

  protected target(id: string) { this.store.routeTarget.set(id === this.store.focus() ? null : id); }

  private async load(f: string, mode: number, target: string | null) {
    const n = ++this.seq;
    if (target) {
      const r = await this.api.route(f, target);
      if (n !== this.seq) return;
      this.data = { pm: true, cols: r.columns.map(c => ({ ...c, ids: [...c.ids] })), links: r.links, hint: r.hint, none: r.none };
    } else {
      const a: Around = await this.api.around(f, mode);
      if (n !== this.seq) return;
      this.data = { pm: false, cols: a.columns.map(c => ({ ...c, ids: [...c.ids] })), links: a.links, dist: a.dist, hint: a.hint };
    }
    this.render();
  }

  private render() {
    const d = this.data, sv = this.svRef().nativeElement, nd = this.ndRef().nativeElement, inn = this.innRef().nativeElement;
    if (!d) return;
    this.mapRef().nativeElement.classList.remove('dim');
    this.store.hint.set(d.hint);
    if (d.pm && d.none) {
      sv.innerHTML = ''; inn.style.height = '200px'; inn.style.width = '';
      nd.innerHTML = `<p class="empty">${esc(d.hint)}</p>`;
      return;
    }
    const focus = this.store.focus(), target = this.store.routeTarget();
    const cols = d.cols.map(c => c.ids.filter(id => this.store.nodes.has(id)));
    const nc = cols.length, W = this.scRef().nativeElement.clientWidth || 800;
    const colW = Math.max(d.pm ? 220 : 196, (W - 32) / nc), rowH = 52, top = 56;
    const nb = new Map<string, string[]>();
    d.links.forEach(e => { (nb.get(e.s) ?? nb.set(e.s, []).get(e.s)!).push(e.d); (nb.get(e.d) ?? nb.set(e.d, []).get(e.d)!).push(e.s); });
    const maxLen = Math.max(...cols.map(c => c.length)), Y = new Map<string, number>();
    const place = () => cols.forEach(c => { const off = (maxLen - c.length) / 2; c.forEach((id, i) => Y.set(id, off + i)); });
    const N = (id: string) => this.store.nodes.get(id)!;
    cols.forEach(c => c.sort((a, b) => N(a).type.localeCompare(N(b).type) || N(a).title.localeCompare(N(b).title)));
    place();
    // barycentre passes: order each column by the mean row of its neighbours, so links cross less
    for (let p = 0; p < 8; p++) {
      cols.forEach(c => {
        const k = new Map<string, number>();
        c.forEach(id => { const ns = nb.get(id) ?? []; k.set(id, ns.length ? ns.reduce((s, x) => s + (Y.get(x) ?? 0), 0) / ns.length : Y.get(id)!); });
        c.sort((a, b) => k.get(a)! - k.get(b)!);
      });
      place();
    }
    const X = new Map<string, number>(), yy = (id: string) => top + Y.get(id)! * rowH + rowH / 2;
    cols.forEach((c, ci) => c.forEach(id => X.set(id, 16 + ci * colW + colW / 2)));
    const IW = 32 + nc * colW, IH = top + maxLen * rowH + 48;
    inn.style.width = IW + 'px'; inn.style.height = IH + 'px';
    nd.style.setProperty('--nw', (colW - 30) + 'px');
    nd.innerHTML = d.cols.map((c, ci) => `<div class="lane" style="left:${16 + ci * colW + colW / 2}px">${esc(c.head)}</div>`).join('') +
      cols.flat().map(id => {
        const n = N(id), me = id === focus || (d.pm && id === target), far = !d.pm && d.dist[id] === 2;
        return `<button class="n t-${n.type}${me ? ' me' : ''}${far ? ' far' : ''}" data-id="${esc(id)}" title="${esc(n.title)}" style="transform:translate(${X.get(id)!.toFixed(1)}px,${yy(id).toFixed(1)}px) translate(-50%,-50%)"><span class="ic">${svgIcon(n.type)}</span><span class="tx"><span class="l">${esc(n.title)}</span></span></button>`;
      }).join('');
    const Wd = new Map<string, number>();
    nd.querySelectorAll<HTMLElement>('.n').forEach(b => Wd.set(b.dataset['id']!, b.offsetWidth));
    sv.setAttribute('width', String(IW)); sv.setAttribute('height', String(IH));
    const q = (v: number) => v.toFixed(1);
    sv.innerHTML = d.links.filter(e => X.has(e.s) && X.has(e.d)).map(e => {
      let a = e.s, b = e.d;
      if (X.get(a)! > X.get(b)!) [a, b] = [b, a];
      const x0 = X.get(a)! + Wd.get(a)! / 2, y0 = yy(a), y1 = yy(b);
      let path: string, mx: number;
      if (X.get(a) === X.get(b)) {
        const x1 = X.get(b)! + Wd.get(b)! / 2, bx = Math.max(x0, x1) + 40;
        path = `M${q(x0)} ${q(y0)}C${q(bx)} ${q(y0)} ${q(bx)} ${q(y1)} ${q(x1)} ${q(y1)}`; mx = bx - 10;
      } else {
        const x1 = X.get(b)! - Wd.get(b)! / 2, m = (x0 + x1) / 2;
        path = `M${q(x0)} ${q(y0)}C${q(m)} ${q(y0)} ${q(m)} ${q(y1)} ${q(x1)} ${q(y1)}`; mx = m;
      }
      const o = d.pm ? (e as Route['links'][number]).v : e.s === focus ? e.d : e.d === focus ? e.s : null;
      const k = `data-a="${esc(e.s)}" data-b="${esc(e.d)}"`;
      return `<path ${k} class="${o ? 'f' : ''}${e.c ? ' inf' : ''}"${o ? ` style="--c:var(--t-${N(o).type})"` : ''} d="${path}"/>` +
        (d.pm ? `<text ${k} x="${q(mx)}" y="${q((y0 + y1) / 2 - 6)}" text-anchor="middle">${esc((e as Route['links'][number]).label)}</text>` : '');
    }).join('');
  }

  /** Hover: light up the route(s) from the focus to this card and write one of them out. */
  private trace(id: string) {
    const d = this.data; if (!d || (d.pm && d.none)) return;
    const focus = this.store.focus(), T = (x: string) => this.store.title(x), rel = (u: string, v: string) => this.store.rel(u, v);
    const on = new Set([id]), eo = new Set<string>();
    const add = (a: string, b: string) => { on.add(a); on.add(b); eo.add(a + '|' + b); eo.add(b + '|' + a); };
    let s = '';
    if (!d.pm) {
      const lvl = d.dist[id];
      if (lvl === 1) { add(focus, id); s = `${T(focus)} · ${rel(focus, id)} · ${T(id)}`; }
      else if (lvl === 2) {
        const vias = d.links.filter(e => e.s === id || e.d === id).map(e => e.s === id ? e.d : e.s).filter(v => d.dist[v] === 1);
        vias.forEach(v => { add(focus, v); add(v, id); });
        if (vias[0]) s = `${T(focus)} · ${rel(focus, vias[0])} · ${T(vias[0])} · ${rel(vias[0], id)} · ${T(id)}${vias.length > 1 ? `   (+${vias.length - 1} more route${vias.length > 2 ? 's' : ''})` : ''}`;
      } else d.links.forEach(e => { if (e.s === id || e.d === id) add(e.s, e.d); });
    } else {
      const up = new Map<string, string[]>(), dn = new Map<string, string[]>();
      d.links.forEach(e => { (up.get(e.v) ?? up.set(e.v, []).get(e.v)!).push(e.u); (dn.get(e.u) ?? dn.set(e.u, []).get(e.u)!).push(e.v); });
      const walk = (g: Map<string, string[]>) => {
        const st = [id];
        while (st.length) { const x = st.pop()!; (g.get(x) ?? []).forEach(y => { if (!eo.has(x + '|' + y)) { add(x, y); st.push(y); } }); }
      };
      walk(up); walk(dn);
      const ch = [id]; let x = id;
      while (up.get(x)) { x = up.get(x)![0]; ch.unshift(x); }
      x = id; while (dn.get(x)) { x = dn.get(x)![0]; ch.push(x); }
      s = ch.map((c, i) => (i ? ` · ${rel(ch[i - 1], c)} · ` : '') + T(c)).join('');
    }
    this.mapRef().nativeElement.classList.add('dim');
    this.ndRef().nativeElement.querySelectorAll<HTMLElement>('.n').forEach(b => b.classList.toggle('on', on.has(b.dataset['id']!)));
    this.svRef().nativeElement.querySelectorAll<SVGElement>('[data-a]').forEach(p => p.classList.toggle('on', eo.has(p.dataset['a'] + '|' + p.dataset['b'])));
    this.store.hint.set(s || d.hint);
  }

  private untrace() {
    this.mapRef().nativeElement.classList.remove('dim');
    if (this.data) this.store.hint.set(this.data.hint);
  }

  private bind() {
    const nd = this.ndRef().nativeElement;
    const card = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('.n');
    nd.addEventListener('pointerover', e => { const b = card(e); if (b) this.trace(b.dataset['id']!); });
    nd.addEventListener('pointerout', e => { const t = e.relatedTarget as HTMLElement | null; if (!t?.closest?.('#mnodes .n')) this.untrace(); });
    nd.addEventListener('focusin', e => { const b = card(e); if (b) this.trace(b.dataset['id']!); });
    nd.addEventListener('click', e => { const b = card(e); if (b && b.dataset['id'] !== this.store.focus()) this.store.go(b.dataset['id']!); });
  }
}
