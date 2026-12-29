import { Component, computed, effect, inject, signal } from '@angular/core';
import { V5 } from '../core/models';
import { GraphStore } from '../core/store';
import { ROLE, TaskStore, scntTxt, vsum } from '../core/tasks';

const HINT = 'Each cell counts the tasks a person has in an epic, in the role chosen in the header; a red dot means some are blocked. Click a cell for its tasks, a name to select it. The matrix follows the selection: a person shows their team, a project its epics.';

interface Scope { people?: Set<string>; conts?: Set<string>; label: string; }

/** People × epics: each cell holds the tasks one person has in one epic, in the chosen role. Follows the selection. */
@Component({
  selector: 'app-matrix-view',
  host: { class: 'view' },
  template: `
    <div id="matrix">
      <div id="mxbar"><b>People × epics</b><span>{{ m().label }} · tasks as {{ role[ts.role()] }} · {{ ts.winText() }}{{ m().cut }}</span></div>
      <div id="mxsc" (pointerleave)="hl.set(null); store.hint.set(hint)">
        @if (m().note) { <p class="mxn">{{ m().note }}</p> }
        @else {
          <table class="mx">
            <thead><tr><th></th><th class="tot">all</th><th class="gap"></th>
              @for (c of m().cols; track c; let j = $index) {
                <th [class.cur]="c === store.focus()" [class.on]="hl()?.[1] === j">
                  <button (click)="store.go(c)" [title]="proj(c) + ' · ' + colName(c)"><span>{{ colName(c) }}</span></button>
                </th>
              }
            </tr></thead>
            <tbody>
              @for (p of m().rows; track p; let i = $index) {
                <tr>
                  <th [class.on]="hl()?.[0] === i"><button class="li t-employee" [class.cur]="p === store.focus()" (click)="store.go(p)" [title]="store.title(p) + ' · ' + (store.nodes.get(p)?.sub ?? '')">
                    <i></i><span>{{ store.title(p) }}</span><small>{{ team(p) }}</small></button></th>
                  <td class="tot">{{ m().rowT.get(p) }}</td><td class="gap"></td>
                  @for (c of m().cols; track c; let j = $index) {
                    @if (cell(p, c); as v) {
                      <td><button class="mc" [class.hi]="shade(v) > .58" [class.b]="v[3] > 0" [style.--a]="shade(v).toFixed(2)"
                                  [attr.aria-label]="store.title(p) + ', ' + colName(c) + ': ' + sum(v) + ' tasks'"
                                  (pointerenter)="over(i, j, p, c, v)" (click)="openCell(p, c)">{{ sum(v) }}</button></td>
                    } @else { <td><span class="mc" aria-hidden="true"></span></td> }
                  }
                </tr>
              }
              <tr class="ft"><th>All people above</th><td></td><td></td>
                @for (c of m().cols; track c) { <td class="tot">{{ colSum(c) || '' }}</td> }
              </tr>
            </tbody>
          </table>
        }
      </div>
    </div>
  `,
})
export class MatrixView {
  protected store = inject(GraphStore);
  protected ts = inject(TaskStore);
  protected role = ROLE;
  protected hint = HINT;
  protected hl = signal<[number, number] | null>(null);
  protected sum = vsum;

  constructor() {
    effect(() => this.store.hint.set(HINT));
  }

  private kidsDeep(id: string, type: string) {
    const out: string[] = [], st = [...(this.store.ch.get(id) ?? [])];
    while (st.length) { const c = st.pop()!; if (this.store.nodes.get(c)?.type === type) out.push(c); st.push(...(this.store.ch.get(c) ?? [])); }
    return out;
  }

  /** Which people and epics, from the selection. */
  private scope(f: string): Scope | null {
    const s = this.store, n = s.nodes.get(f), ru = this.ts.ru();
    if (!n || !ru) return null;
    const par = s.par.get(f)?.[0];
    if (n.type === 'employee') {
      const ps = par ? (s.ch.get(par) ?? []).filter(c => s.nodes.get(c)?.type === 'employee') : [f];
      return { people: new Set(ps), label: `${n.title} and team (${par ? s.title(par) : ''})` };
    }
    if (n.type === 'dept') return { people: new Set(this.kidsDeep(f, 'employee')), label: n.title };
    if (n.type === 'project') return { conts: new Set(this.ts.contsOf(f)), label: `Epics of ${n.title}` };
    if (n.type === 'epic' && par) return { conts: new Set(this.ts.contsOf(par)), label: `Epics of ${s.title(par)}` };
    if (n.type === 'client') {
      const ps = (s.lat.get(f) ?? []).filter(l => l.t === 'client' && l.dir === 0).map(l => l.id);
      return { conts: new Set(ps.flatMap(p => this.ts.contsOf(p))), label: `Projects of ${n.title}` };
    }
    // a product, a component, a platform or a subject area: epics with tasks on its components
    let cs: string[] = [];
    if (n.type === 'component') cs = [f, ...this.kidsDeep(f, 'component')];
    else if (n.type === 'product') cs = this.kidsDeep(f, 'component');
    else if (n.type === 'env' || n.type === 'domain') {
      const link = n.type === 'env' ? 'runs' : 'area';
      cs = [...new Set([f, ...this.kidsDeep(f, n.type)].flatMap(x => (s.lat.get(x) ?? []).filter(l => l.t === link && l.dir === 1).map(l => l.id)))]
        .filter(x => s.nodes.get(x)?.type === 'component');
    }
    if (!cs.length) return null;
    const conts = new Set<string>();
    cs.forEach(c => ru.comp.get(c)?.forEach((_, k) => conts.add(k)));
    return { conts, label: `Epics with tasks on ${n.title}${n.type === 'component' ? '' : "'s components"}` };
  }

  protected m = computed(() => {
    const f = this.store.focus(), r = this.ts.role(), ru = this.ts.ru(), s = this.store;
    this.store.version();
    const empty = { label: s.title(f), cut: '', rows: [] as string[], cols: [] as string[], rowT: new Map<string, number>(), cells: new Map<string, V5>(), max: 1 };
    if (!ru) return { ...empty, note: 'Loading Jira tasks…' };
    const sc = this.scope(f);
    if (!sc) return { ...empty, note: 'The matrix needs people or epics to compare. Select a person, a team, a project, an epic, a client, a product or a component, a platform or a subject area.' };
    const cells = new Map<string, V5>(), rowT = new Map<string, number>(), colT = new Map<string, number>();
    ru.R[r].forEach((m, p) => {
      if (sc.people && !sc.people.has(p)) return;
      m.forEach((v, c) => {
        if (sc.conts && !sc.conts.has(c)) return;
        const n = vsum(v); if (!n) return;
        cells.set(p + '|' + c, v);
        rowT.set(p, (rowT.get(p) ?? 0) + n); colT.set(c, (colT.get(c) ?? 0) + n);
      });
    });
    if (!cells.size) return { ...empty, label: sc.label, note: `No tasks here with someone as ${ROLE[r]} (${this.ts.winText()}). Try another role or a wider window in the header.` };
    // the busiest 40 people and 24 epics; the selected one always stays
    const keep = (m: Map<string, number>, n: number) => {
      const out = [...m].sort((x, y) => y[1] - x[1]).map(x => x[0]).slice(0, n);
      if (m.has(f) && !out.includes(f)) out[n - 1] = f;
      return out;
    };
    const rows = keep(rowT, 40), cols = keep(colT, 24);
    rows.sort((a, b) => this.team(a).localeCompare(this.team(b)) || rowT.get(b)! - rowT.get(a)!);
    cols.sort((a, b) => this.proj(a).localeCompare(this.proj(b)) || colT.get(b)! - colT.get(a)!);
    let max = 1;
    rows.forEach(p => cols.forEach(c => { const v = cells.get(p + '|' + c); if (v) max = Math.max(max, vsum(v)); }));
    const cut = [rows.length < rowT.size ? `${rows.length} of ${rowT.size} people` : '', cols.length < colT.size ? `${cols.length} of ${colT.size} epics` : ''].filter(Boolean);
    return { label: sc.label, cut: cut.length ? ` · the busiest ${cut.join(' and ')}` : '', rows, cols, rowT, cells, max, note: '' };
  });

  protected cell(p: string, c: string) { return this.m().cells.get(p + '|' + c); }
  protected shade(v: V5) { return .12 + .78 * Math.sqrt(vsum(v) / this.m().max); }
  protected colSum(c: string) { return this.m().rows.reduce((a, p) => a + (this.cell(p, c) ? vsum(this.cell(p, c)!) : 0), 0); }
  protected team(p: string) { const t = this.store.par.get(p)?.[0]; return t ? this.store.title(t) : ''; }
  protected proj(c: string) { return this.store.nodes.get(c)?.type === 'project' ? this.store.title(c) : this.store.title(this.store.par.get(c)?.[0] ?? c); }
  protected colName(c: string) { return this.store.nodes.get(c)?.type === 'project' ? `${this.store.title(c)}: no epic` : this.store.title(c); }

  protected over(i: number, j: number, p: string, c: string, v: V5) {
    this.hl.set([i, j]);
    const n = vsum(v);
    this.store.hint.set(`${this.store.title(p)} · ${this.store.title(c)}: ${n} task${n === 1 ? '' : 's'} as ${ROLE[this.ts.role()]} · ${scntTxt(v)}. Click to list them.`);
  }

  protected openCell(p: string, c: string) {
    this.ts.open(`${this.store.title(p)} · ${this.store.title(c)}`, { scope: p, container: c }, `as ${ROLE[this.ts.role()]} · ${this.ts.winText()}`);
  }
}
