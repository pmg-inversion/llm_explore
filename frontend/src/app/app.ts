import { Component, HostListener, inject } from '@angular/core';
import { GraphStore } from './core/store';
import { View } from './core/models';
import { FocusView } from './views/focus-view';
import { MapView } from './views/map-view';
import { LayersView } from './views/layers-view';
import { DetailsPanel } from './panel/details-panel';
import { Legend } from './panel/legend';
import { SearchBox } from './shared/search-box';
import { BrowseDialog } from './shared/browse-dialog';

@Component({
  selector: 'app-root',
  imports: [FocusView, MapView, LayersView, DetailsPanel, Legend, SearchBox, BrowseDialog],
  template: `
    <header>
      <div class="brand">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="3.5" r="1.8"/><circle cx="12" cy="20.5" r="1.8"/><circle cx="3.5" cy="12" r="1.8"/><circle cx="20.5" cy="12" r="1.8"/><path d="M12 5.3v3.5M12 15.2v3.5M5.3 12h3.5M15.2 12h3.5"/></svg>
        <b>Plexus</b><span>entity graph</span>
      </div>
      <app-search-box placeholder="Search people, products, epics…   Ctrl K" (picked)="store.go($event)" />
      <button class="bt" aria-haspopup="dialog" (click)="store.browse.set('go')">Browse all</button>
      <div class="seg" role="group" aria-label="View">
        @for (v of views; track v.id) {
          <button [attr.aria-pressed]="store.view() === v.id" (click)="store.view.set(v.id)">{{ v.name }}</button>
        }
      </div>
      <label class="tog" [style.visibility]="store.view() === 'focus' ? '' : 'hidden'">
        <input type="checkbox" [checked]="store.adv()" (change)="store.adv.set($any($event.target).checked)"> Advanced
      </label>
    </header>
    <main>
      <section id="stage" aria-label="Graph">
        @if (store.ready()) {
          @switch (store.view()) {
            @case ('focus') { <app-focus-view /> }
            @case ('map') { <app-map-view /> }
            @case ('3d') { <app-layers-view /> }
          }
          @if (store.view() !== 'map') {
            <div id="crumbs">
              <button id="back" [disabled]="!store.history().length" (click)="store.back()">← Back</button>
              <span id="trail">
                @for (id of trail(); track $index; let last = $last) {
                  <button (click)="store.go(id)">{{ store.title(id) }}</button>@if (!last) { › }
                }
              </span>
            </div>
          }
          <p id="hint">{{ store.hint() }}</p>
        } @else {
          <p class="empty">{{ store.error() ?? 'Loading the graph…' }}</p>
        }
      </section>
      <aside id="panel">
        <app-legend />
        @if (store.ready()) { <app-details-panel /> }
      </aside>
    </main>
    <app-browse-dialog />
  `,
})
export class App {
  protected store = inject(GraphStore);
  protected views: { id: View; name: string }[] = [{ id: 'focus', name: 'Focus' }, { id: 'map', name: 'Map' }, { id: '3d', name: '3D layers' }];

  constructor() { this.store.load(); }

  protected trail() { return this.store.history().slice(-4); }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      (document.querySelector('header .search input') as HTMLInputElement | null)?.focus();
    } else if (e.key === 'Backspace' && e.altKey) this.store.back();
    else if (e.key === 'Escape' && this.store.browse()) this.store.browse.set(null);
  }
}
