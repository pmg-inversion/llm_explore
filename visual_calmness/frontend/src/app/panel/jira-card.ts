import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Api } from '../core/api';
import { TRole, TaskSummary, V5 } from '../core/models';
import { GraphStore } from '../core/store';
import { CATN, CATS, ROLE, TaskStore, scntTxt } from '../core/tasks';

const ROLE_TYPES = ['employee', 'dept'];
const ALL_TYPES = ['epic', 'project', 'client', 'component', 'product', 'env', 'domain'];

/** Status counts as a thin bar of colours. */
@Component({
  selector: 'app-sbar',
  host: { class: 'sbar', '[attr.title]': 'title()' },
  template: `@for (x of v(); track $index) { @if (x) { <i [style.flex]="x" [style.background]="'var(--s-' + cats[$index] + ')'"></i> } }`,
})
export class SBar {
  readonly v = input.required<V5>();
  protected cats = CATS;
  protected title = computed(() => scntTxt(this.v()));
}

/** The panel's Jira card: what the selected entity has in Jira, by role and status. Each row opens its tasks. */
@Component({
  selector: 'app-jira-card',
  imports: [SBar, NgTemplateOutlet],
  template: `
    @if (s(); as s) {
      <h3>Jira tasks · {{ ts.winText() }}</h3>
      @if (!s.total && !anyRole(s)) {
        <p class="src">No tasks {{ ts.win() === 0 ? 'open' : 'in this window (' + ts.winText() + ')' }}.</p>
      } @else {
        @if (s.roles.length) {
          <div class="wk">
            @for (r of s.roles; track r.role) {
              <button class="wr" [class.off]="!r.n" data-wk (click)="r.n && openRole(r.role)">
                <span>As {{ role[r.role] }}@if (r.role === ts.role()) { <small> · on links</small> }</span><b>{{ r.n }}</b><app-sbar [v]="r.v" />
              </button>
            }
          </div>
        } @else {
          <button class="wr" data-wk (click)="openAll()"><span>All tasks{{ via() }}</span><b>{{ s.total }}</b><app-sbar [v]="s.v" /></button>
          <p class="scnt">@for (c of cats; track c; let i = $index) { @if (s.v[i]) { <span><i class="sdot" [style.--s]="'var(--s-' + c + ')'"></i>{{ s.v[i] }} {{ catn[c].toLowerCase() }}</span> } }</p>
        }
        @if (s.total) {
          @if (s.people.length) {
            <h4>Busiest {{ role[ts.role()] }}s</h4>
            <ul>@for (x of s.people; track x.id) { <ng-container *ngTemplateOutlet="li; context: { $implicit: x }" /> }</ul>
          }
          @if (s.epics.length && (s.epics.length > 1 || type() !== 'project')) {
            <h4>Epics{{ type() === 'employee' ? ' · as ' + role[ts.role()] : '' }}</h4>
            <ul>@for (x of s.epics; track x.id) { <ng-container *ngTemplateOutlet="li; context: { $implicit: x }" /> }</ul>
          }
        }
      }
    }
    <ng-template #li let-x>
      @if (store.nodes.get(x.id); as n) {
        <li><button class="li t-{{ n.type }}" (click)="store.go(n.id)"><i></i><span>{{ n.title }}{{ n.type === 'project' && type() !== 'project' ? ' (no epic)' : '' }}</span><small>{{ x.n }} · {{ x.open }} open</small></button></li>
      }
    </ng-template>
  `,
})
export class JiraCard {
  protected store = inject(GraphStore);
  protected ts = inject(TaskStore);
  private api = inject(Api);
  protected s = signal<TaskSummary | null>(null);
  protected role = ROLE; protected cats = CATS; protected catn = CATN;
  protected type = computed(() => this.store.focusNode()?.type ?? '');
  protected via = computed(() => ['env', 'domain', 'product'].includes(this.type()) ? ' on its components' : '');
  private seq = 0;

  constructor() {
    effect(() => {
      const f = this.store.focus(), t = this.type(), r = this.ts.role(), w = this.ts.win();
      this.ts.ru();   // refetch after a sync
      untracked(() => {
        const n = ++this.seq;
        if (!f || !(ROLE_TYPES.includes(t) || ALL_TYPES.includes(t))) { this.s.set(null); return; }
        this.api.taskSummary(f, r, w).then(s => { if (n === this.seq) this.s.set(s); }).catch(() => { if (n === this.seq) this.s.set(null); });
      });
    });
  }

  protected anyRole(s: TaskSummary) { return s.roles.some(r => r.n); }

  protected openRole(r: TRole) {
    const f = this.store.focus();
    this.ts.open(`${this.store.title(f)} · as ${ROLE[r]}`, { scope: f, role: r });
  }

  protected openAll() {
    const f = this.store.focus();
    this.ts.open(`${this.store.title(f)} · all tasks`, { scope: f });
  }
}
