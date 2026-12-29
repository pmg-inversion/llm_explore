import { Component, effect, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { Details } from '../core/models';
import { GraphStore } from '../core/store';
import { JiraCard } from './jira-card';

/** The selected entity: where it comes from, an automatic finding, all its links grouped by type, editable notes. */
@Component({
  selector: 'app-details-panel',
  imports: [JiraCard],
  template: `
    @if (d(); as d) {
      <div id="pinfo" aria-live="polite">
        <p class="kind">{{ d.typeName }}@if (d.parents.length) { in {{ names(d.parents) }} }</p>
        <h2>{{ d.node.title }}</h2>
        <p class="sub">{{ d.node.sub }}</p>
        @if (d.insight; as ins) { <p class="ins" [class.warn]="ins.warn">{{ ins.text }}</p> }
        <p class="src">Source: {{ d.sourceText }}</p>
        <app-jira-card />
        @if (d.parents.length) {
          <h3>Parent</h3>
          <ul>@for (n of d.parents; track n.id) { <li><button class="li t-{{ n.type }}" (click)="store.go(n.id)"><i></i><span>{{ n.title }}</span><small>{{ n.sub }}</small></button></li> }</ul>
        }
        @if (d.children.length) {
          <h3>Children · {{ d.children.length }}</h3>
          <ul>@for (n of d.children; track n.id) { <li><button class="li t-{{ n.type }}" (click)="store.go(n.id)"><i></i><span>{{ n.title }}</span><small>{{ n.sub }}</small></button></li> }</ul>
        }
        @for (g of d.groups; track g.label) {
          <h3>{{ g.label }} · {{ g.items.length }}</h3>
          <ul>@for (n of g.items; track n.id) {
            <li><button class="li t-{{ n.type }}" (click)="store.go(n.id)"><i></i><span>{{ n.title }}</span>
              <small>{{ n.confidence ? 'inferred · ' + n.confidence + '%' : n.sub }}</small></button></li>
          }</ul>
        }
        <h3>Notes</h3>
        @if (editing()) {
          <textarea id="notes" rows="5" [value]="draft()" (input)="draft.set($any($event.target).value)" aria-label="Notes"></textarea>
          <div class="row"><button class="bt" (click)="save(d)" [disabled]="saving()">Save</button><button class="bt" (click)="editing.set(false)">Cancel</button></div>
        } @else {
          <p class="note">{{ d.notes || 'No notes yet.' }}</p>
          <button class="bt small" (click)="draft.set(d.notes ?? ''); editing.set(true)">Edit notes</button>
        }
        <p class="foot">Dashed links are inferred from GitLab and Jira activity.</p>
      </div>
    }
  `,
})
export class DetailsPanel {
  protected store = inject(GraphStore);
  private api = inject(Api);
  protected d = signal<Details | null>(null);
  protected editing = signal(false);
  protected draft = signal('');
  protected saving = signal(false);
  private seq = 0;

  constructor() {
    effect(() => {
      const f = this.store.focus();
      this.store.version();
      if (!f) return;
      const n = ++this.seq;
      this.editing.set(false);
      this.api.details(f).then(d => { if (n === this.seq) this.d.set(d); });
    });
  }

  protected names(ns: { title: string }[]) { return ns.map(n => n.title).join(', '); }

  protected async save(d: Details) {
    this.saving.set(true);
    try {
      this.d.set(await this.api.saveNotes(d.node.id, this.draft()));
      this.editing.set(false);
    } finally { this.saving.set(false); }
  }
}
