import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NodeRef } from '../core/models';
import { GraphStore } from '../core/store';

/** Type-ahead over every entity (client-side: the compact graph is already loaded, so results appear per keystroke). */
@Component({
  selector: 'app-search-box',
  host: { class: 'search' },
  template: `
    <input type="search" autocomplete="off" [placeholder]="placeholder()" [attr.aria-label]="label()"
           [value]="q()" (input)="q.set($any($event.target).value); sel.set(0)" (keydown)="key($event)" (blur)="q.set('')">
    @if (hits().length) {
      <ul class="res" role="listbox">
        @for (n of hits(); track n.id; let i = $index) {
          <li role="option" class="t-{{ n.type }}" [attr.aria-selected]="i === sel()" (mousedown)="$event.preventDefault(); pick(n)">
            <i></i>{{ n.title }}<small>{{ store.typeName(n.type) }}</small>
          </li>
        }
      </ul>
    }
  `,
})
export class SearchBox {
  protected store = inject(GraphStore);
  readonly placeholder = input('Search people, products, epics…');
  readonly label = input('Search entities');
  readonly picked = output<string>();
  protected q = signal('');
  protected sel = signal(0);
  protected hits = computed(() => {
    const s = this.q().trim().toLowerCase();
    if (!s) return [];
    return [...this.store.nodes.values()]
      .filter(n => (n.title + ' ' + n.sub).toLowerCase().includes(s))
      .sort((a, b) => Number(!a.title.toLowerCase().startsWith(s)) - Number(!b.title.toLowerCase().startsWith(s)) || a.title.localeCompare(b.title))
      .slice(0, 8);
  });

  protected key(e: KeyboardEvent) {
    const h = this.hits();
    if (e.key === 'ArrowDown') { this.sel.set(Math.min(h.length - 1, this.sel() + 1)); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { this.sel.set(Math.max(0, this.sel() - 1)); e.preventDefault(); }
    else if (e.key === 'Enter' && h[this.sel()]) this.pick(h[this.sel()]);
    else if (e.key === 'Escape') { this.q.set(''); (e.target as HTMLElement).blur(); }
  }

  protected pick(n: NodeRef) {
    this.q.set('');
    this.picked.emit(n.id);
  }

  focus() { (document.querySelector('header .search input') as HTMLInputElement | null)?.focus(); }
}
