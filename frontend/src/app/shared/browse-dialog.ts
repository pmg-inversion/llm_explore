import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NodeRef } from '../core/models';
import { GraphStore } from '../core/store';

/** Catalogue of everything available, laid out by layer like the Map: choose instead of typing. */
@Component({
  selector: 'app-browse-dialog',
  template: `
    @if (store.browse(); as mode) {
      <div id="browse" role="dialog" aria-modal="true" aria-labelledby="bt" (click)="$event.target === $event.currentTarget && close()" (keydown.escape)="close()">
        <div class="bx">
          <div class="bh">
            <h2 id="bt">{{ mode === 'route' ? 'Connect ' + store.focusNode()?.title + ' to…' : 'Browse all entities' }}</h2>
            <input #bq id="bq" type="search" placeholder="Filter the list…" autocomplete="off" aria-label="Filter entities"
                   [value]="q()" (input)="q.set($any($event.target).value)" (keydown.enter)="first()">
            <button id="bclose" aria-label="Close" (click)="close()">✕</button>
          </div>
          <div id="bcols">
            @for (c of columns(); track c.name) {
              <section class="bc">
                <h3>{{ c.name }}<small>{{ c.count }}</small></h3>
                @for (g of c.groups; track g.type) {
                  @if (c.groups.length > 1) { <div class="tg">{{ g.name }} · {{ g.items.length }}</div> }
                  <ul>
                    @for (n of g.items; track n.id) {
                      <li><button class="li t-{{ n.type }}" [class.cur]="n.id === store.focus()" [title]="n.sub" (click)="choose(n.id)">
                        <i></i><span>{{ n.title }}</span><small>{{ store.adj.get(n.id)?.size ?? 0 }} links</small></button></li>
                    }
                  </ul>
                }
              </section>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class BrowseDialog {
  protected store = inject(GraphStore);
  protected q = signal('');
  private bq = viewChild<ElementRef<HTMLInputElement>>('bq');

  constructor() {
    effect(() => { if (this.store.browse()) { this.q.set(''); queueMicrotask(() => this.bq()?.nativeElement.focus()); } });
  }

  protected columns = computed(() => {
    this.store.version();
    const s = this.q().trim().toLowerCase();
    const ok = (n: NodeRef) => !s || (n.title + ' ' + n.sub + ' ' + this.store.typeName(n.type)).toLowerCase().includes(s);
    return this.store.layers().map((name, l) => {
      const items = [...this.store.nodes.values()].filter(n => this.store.layer(n.type) === l && ok(n));
      const types = [...new Set(items.map(n => n.type))];
      return {
        name, count: items.length,
        groups: types.map(t => ({ type: t, name: this.store.typeName(t), items: items.filter(n => n.type === t).sort((a, b) => a.title.localeCompare(b.title)) })),
      };
    }).filter(c => c.count);
  });

  protected first() { const n = this.columns()[0]?.groups[0]?.items[0]; if (n) this.choose(n.id); }

  protected choose(id: string) {
    const mode = this.store.browse();
    this.store.browse.set(null);
    if (mode === 'route') {
      this.store.routeTarget.set(id === this.store.focus() ? null : id);
      this.store.view.set('map');
    } else this.store.go(id);
  }

  protected close() { this.store.browse.set(null); }
}
