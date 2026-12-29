import { Component, ElementRef, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Api } from '../core/api';
import { Cat, TaskView, V5 } from '../core/models';
import { GraphStore } from '../core/store';
import { CATN, CATS, PRIO, TaskStore, ago } from '../core/tasks';

/** Any set of Jira tasks, most urgent first, filterable by status; each opens into its details. Paged by the server. */
@Component({
  selector: 'app-task-list',
  template: `
    @if (ts.list(); as L) {
      <div id="tpop" role="dialog" aria-labelledby="tpt">
        <div class="tph">
          <h3 id="tpt">{{ L.title }}<small>{{ total() }} task{{ total() === 1 ? '' : 's' }} · {{ L.sub }}</small></h3>
          <button #close id="tpx" aria-label="Close the task list" (click)="ts.list.set(null)">✕</button>
        </div>
        @if (all() > 1) {
          <div class="tpf" role="group" aria-label="Status">
            <button [attr.aria-pressed]="cat() === null" (click)="setCat(null)">All {{ all() }}</button>
            @for (c of cats; track c; let i = $index) {
              @if (v()[i]) {
                <button [attr.aria-pressed]="cat() === c" (click)="setCat(c)"><i class="sdot" [style.--s]="'var(--s-' + c + ')'"></i>{{ catn[c] }} {{ v()[i] }}</button>
              }
            }
          </div>
        }
        <ul id="tpl" #list>
          @for (k of items(); track k.key) {
            <li>
              <button class="tr" [attr.aria-expanded]="openKey() === k.key" (click)="openKey.set(openKey() === k.key ? null : k.key)">
                <i class="sdot" [style.--s]="'var(--s-' + k.cat + ')'"></i>
                <span><b>{{ k.key }}</b>{{ k.title }}</span>
                <small>{{ k.status }} · {{ k.a ? short(k.a) : 'unassigned' }} · {{ k.resolved !== null ? 'closed ' + ago(k.resolved) : 'updated ' + ago(k.updated) }}</small>
              </button>
              @if (openKey() === k.key) {
                <dl class="td">
                  <dt>Status</dt><dd>{{ k.status }}{{ k.status.toLowerCase() === catn[k.cat].toLowerCase() ? '' : ' · ' + catn[k.cat] }}</dd>
                  <dt>Type</dt><dd>{{ k.type }} · {{ prio[k.prio] }} priority</dd>
                  <dt>Epic</dt><dd><ng-container *ngTemplateOutlet="ent; context: { $implicit: k.c !== k.p ? k.c : null, none: 'none' }" /></dd>
                  <dt>Project</dt><dd><ng-container *ngTemplateOutlet="ent; context: { $implicit: k.p, none: 'none' }" /></dd>
                  <dt>Assignee</dt><dd><ng-container *ngTemplateOutlet="ent; context: { $implicit: k.a, none: 'nobody' }" /></dd>
                  <dt>Tester</dt><dd><ng-container *ngTemplateOutlet="ent; context: { $implicit: k.t, none: 'nobody' }" /></dd>
                  <dt>Reporter</dt><dd><ng-container *ngTemplateOutlet="ent; context: { $implicit: k.r, none: 'nobody' }" /></dd>
                  <dt>Components</dt><dd>
                    @for (c of k.comps; track c) { <ng-container *ngTemplateOutlet="ent; context: { $implicit: c, none: '' }" /> } @empty { <span>none</span> }
                  </dd>
                  <dt>Sprint</dt><dd>{{ k.sprint || 'none (backlog)' }}</dd>
                  <dt>Dates</dt><dd>created {{ ago(k.created) }} · updated {{ ago(k.updated) }}{{ k.resolved !== null ? ' · closed ' + ago(k.resolved) : '' }}</dd>
                  @if (ts.jiraLink(k.key); as href) { <dt></dt><dd><a [href]="href" target="_blank" rel="noopener">Open in Jira ↗</a></dd> }
                </dl>
              }
            </li>
          }
          @if (items().length < total()) {
            <li><button class="tpm" [disabled]="busy()" (click)="more()">Show {{ min(50, total() - items().length) }} more of {{ total() - items().length }}</button></li>
          }
          @if (!items().length && !busy()) { <li class="tpm" style="border:0">No tasks.</li> }
        </ul>
      </div>
    }
    <ng-template #ent let-id let-none="none">
      @if (id && store.nodes.has(id)) { <button (click)="store.go(id)">{{ store.title(id) }}</button> } @else if (none) { <span>{{ none }}</span> }
    </ng-template>
  `,
  imports: [NgTemplateOutlet],
})
export class TaskList {
  protected ts = inject(TaskStore);
  protected store = inject(GraphStore);
  private api = inject(Api);
  private closeRef = viewChild<ElementRef<HTMLButtonElement>>('close');
  private listRef = viewChild<ElementRef<HTMLElement>>('list');

  protected cats = CATS; protected catn = CATN; protected prio = PRIO; protected ago = ago; protected min = Math.min;
  protected items = signal<TaskView[]>([]);
  protected total = signal(0);
  protected v = signal<V5>([0, 0, 0, 0, 0]);
  protected cat = signal<Cat | null>(null);
  protected openKey = signal<string | null>(null);
  protected busy = signal(false);
  private seq = 0;

  constructor() {
    effect(() => {
      const L = this.ts.list();
      untracked(() => {
        if (!L) return;
        this.cat.set(null); this.openKey.set(L.open ?? null);
        this.fetch(true);
        requestAnimationFrame(() => this.closeRef()?.nativeElement.focus({ preventScroll: true }));
      });
    });
  }

  /** All tasks of the list, whatever the status filter. */
  protected all() { return this.v().reduce((a, b) => a + b, 0); }

  protected setCat(c: Cat | null) { this.cat.set(c); this.fetch(true); }

  protected more() { this.fetch(false); }

  private async fetch(reset: boolean) {
    const L = this.ts.list(); if (!L) return;
    const n = ++this.seq, page = reset ? 0 : Math.ceil(this.items().length / 50);
    this.busy.set(true);
    try {
      const r = await this.api.tasks({ ...L.q, cat: this.cat(), page, size: 50 });
      if (n !== this.seq) return;
      this.total.set(r.total); this.v.set(r.v);
      this.items.set(reset ? r.items : [...this.items(), ...r.items]);
      if (reset) this.listRef()?.nativeElement.scrollTo({ top: 0 });
    } finally { if (n === this.seq) this.busy.set(false); }
  }

  protected short(id: string) {
    const t = this.store.title(id).split(' ');
    return t.length > 1 ? t[0][0] + '. ' + t.slice(1).join(' ') : t[0];
  }
}
