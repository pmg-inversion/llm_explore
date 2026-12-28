import { Component, computed, inject } from '@angular/core';
import { GraphStore } from '../core/store';

type Kind = 'solid' | 'dash' | 'dot' | 'thin' | 'grey' | 'acc' | 'peek' | 'plane' | 'label';

const LEG: Record<string, [Kind, string][]> = {
  focus: [['solid', 'Direct link. Its colour is the type of the entity at the far end'], ['dash', 'Inferred from GitLab or Jira activity'],
    ['dot', 'Sibling: shares a parent with the centre'], ['thin', 'Link between two neighbours (Advanced)'],
    ['acc', 'Links of the card under the mouse'], ['peek', 'Peek: other links of the hovered card']],
  map: [['solid', 'Direct link to the selected entity. Colour = type at the far end'], ['grey', 'Link at the second step'],
    ['dash', 'Inferred from GitLab or Jira activity'], ['acc', 'Route traced to the card under the mouse']],
  route: [['solid', 'Route step. Colour = type of the entity it leads to'], ['label', 'Text on each line names the link type'],
    ['dash', 'Inferred from GitLab or Jira activity'], ['acc', 'One route traced through the card under the mouse']],
  '3d': [['grey', 'All other links, faint'], ['solid', 'Links of the selected or hovered entity. Colour = type at the far end'],
    ['dash', 'Inferred from GitLab or Jira activity'], ['plane', 'Highlighted plane: the layer under the mouse in the list']],
};
const NAME: Record<string, string> = { focus: 'Focus', map: 'Map', route: 'Map, route', '3d': '3D layers' };

/** "How to read this view": entity colours plus the line styles of the open view. */
@Component({
  selector: 'app-legend',
  template: `
    <details id="legend" [open]="store.legendOpen()" (toggle)="store.legendOpen.set($any($event.target).open)">
      <summary>How to read this view</summary>
      <div id="legb">
        <h4>Card and dot colour: entity type</h4>
        <div class="lgt">@for (t of types(); track t.key) { <span class="t-{{ t.key }}"><i></i>{{ t.name }}</span> }</div>
        <h4>Lines in {{ name() }}</h4>
        <div class="lgl">
          @for (row of rows(); track row[1]) {
            <svg viewBox="0 0 38 12" aria-hidden="true">
              @switch (row[0]) {
                @case ('solid') {
                  <line x1="2" y1="2" x2="36" y2="2" style="stroke:var(--t-employee);stroke-width:2"/>
                  <line x1="2" y1="6" x2="36" y2="6" style="stroke:var(--t-product);stroke-width:2"/>
                  <line x1="2" y1="10" x2="36" y2="10" style="stroke:var(--t-domain);stroke-width:2"/>
                }
                @case ('dash') { <line x1="2" y1="6" x2="36" y2="6" style="stroke:var(--mute);stroke-width:1.8;stroke-dasharray:4 3"/> }
                @case ('dot') { <line x1="2" y1="6" x2="36" y2="6" style="stroke:var(--edge);stroke-width:2.4;stroke-dasharray:1 5;stroke-linecap:round"/> }
                @case ('thin') { <line x1="2" y1="6" x2="36" y2="6" style="stroke:var(--edge);stroke-width:1"/> }
                @case ('grey') { <line x1="2" y1="6" x2="36" y2="6" style="stroke:var(--edge);stroke-width:1.8"/> }
                @case ('acc') { <line x1="2" y1="6" x2="36" y2="6" style="stroke:var(--acc);stroke-width:3"/> }
                @case ('peek') { <line x1="2" y1="6" x2="36" y2="6" style="stroke:var(--t-employee);stroke-width:1.8;stroke-dasharray:3 4"/> }
                @case ('plane') { <path d="M9 1h28l-7 10H2z" style="fill:color-mix(in srgb,var(--acc) 20%,transparent);stroke:var(--acc)"/> }
                @case ('label') {
                  <line x1="2" y1="6" x2="36" y2="6" style="stroke:var(--edge);stroke-width:1.8"/>
                  <rect x="10" y="1" width="18" height="10" rx="3" style="fill:var(--panel);stroke:var(--mute)"/>
                }
              }
            </svg>
            <span>{{ row[1] }}</span>
          }
        </div>
      </div>
    </details>
  `,
})
export class Legend {
  protected store = inject(GraphStore);
  private key = computed(() => this.store.view() === 'map' ? (this.store.routeActive() ? 'route' : 'map') : this.store.view());
  protected rows = computed(() => LEG[this.key()]);
  protected name = computed(() => NAME[this.key()]);
  protected types = computed(() => Object.entries(this.store.meta()?.types ?? {}).map(([key, t]) => ({ key, name: t.name })));
}
