import { Component, computed, inject } from '@angular/core';
import { GraphStore } from '../core/store';
import { CATN, CATS } from '../core/tasks';

type Kind = 'solid' | 'dash' | 'dot' | 'thin' | 'grey' | 'acc' | 'peek' | 'plane' | 'label' | 'box' | 'copy' | 'ring' | 'dim' | 'task' | 'tile' | 'sbar' | 'more' | 'cell' | 'blk';

const LEG: Record<string, [Kind, string][]> = {
  focus: [['solid', 'Direct link. Its colour is the type of the entity at the far end'],
    ['task', 'Thicker line and a count: Jira tasks behind the link (red count: some are blocked)'], ['dash', 'Inferred from GitLab or Jira activity'],
    ['dot', 'Sibling: shares a parent with the centre'], ['thin', 'Link between two neighbours (Advanced)'],
    ['acc', 'Links of the card under the mouse'], ['peek', 'Peek: other links of the hovered card']],
  map: [['solid', 'Direct link to the selected entity. Colour = type at the far end'], ['grey', 'Link at the second step'],
    ['dash', 'Inferred from GitLab or Jira activity'], ['acc', 'Route traced to the card under the mouse']],
  route: [['solid', 'Route step. Colour = type of the entity it leads to'], ['label', 'Text on each line names the link type'],
    ['dash', 'Inferred from GitLab or Jira activity'], ['acc', 'One route traced through the card under the mouse']],
  '3dp': [['box', 'Box: a group. Boxes inside boxes follow a hierarchy, such as department and team'],
    ['copy', 'One entity in several groups (×2, ×3): its copies are tied together under the mouse'],
    ['ring', 'Ringed: the selected entity (thick) and entities linked to it (thin)'],
    ['dim', 'Faded: not under the mouse, not in the hovered group, or not matching the search']],
  '3dt': [['box', 'Box: a group of tasks. Boxes nest, such as project and epic'],
    ['sbar', 'Bar under a box title: the status of every task in the box'],
    ['more', 'At most 40 tasks per box, most urgent first; "+N more" lists the rest'],
    ['copy', 'A task in several groups (two components): its copies are tied together under the mouse'],
    ['ring', 'Ringed: tasks of the selected entity']],
  matrix: [['cell', 'A cell: tasks of one person in one epic. Darker means more'], ['blk', 'Red dot: some of them are blocked']],
  '3d': [['tile', 'Jira tasks layer: a pie per epic, sized by its tasks, sliced by status'],
    ['task', "Task links of the hovered entity: a person to their epics' pies, a pie to its people"], ['grey', 'All other links, faint'], ['solid', 'Links of the selected or hovered entity. Colour = type at the far end'],
    ['dash', 'Inferred from GitLab or Jira activity'], ['plane', 'Highlighted plane: the layer under the mouse in the list']],
};
const NAME: Record<string, string> = { focus: 'Focus', map: 'Map', route: 'Map, route', '3d': '3D layers', '3dp': 'a layer plane', '3dt': 'the task plane', matrix: 'the matrix' };

/** "How to read this view": entity colours plus the line styles of the open view. */
@Component({
  selector: 'app-legend',
  template: `
    <details id="legend" [open]="store.legendOpen()" (toggle)="store.legendOpen.set($any($event.target).open)">
      <summary>How to read this view</summary>
      <div id="legb">
        @if (key() !== '3dt') {
          <h4>Card and dot colour: entity type</h4>
          <div class="lgt">@for (t of types(); track t.key) { <span class="t-{{ t.key }}"><i></i>{{ t.name }}</span> }</div>
        }
        <h4>Jira task status{{ key() === '3dt' ? ': dot colour' : '' }}</h4>
        <div class="lgt">@for (c of cats; track c) { <span><i [style.background]="'var(--s-' + c + ')'"></i>{{ catn[c] }}</span> }</div>
        <h4>{{ ['3dp', '3dt', 'matrix'].includes(key()) ? 'Reading' : 'Lines in' }} {{ name() }}</h4>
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
                @case ('box') {
                  <rect x="2" y="1" width="34" height="10" rx="3" style="fill:color-mix(in srgb,var(--ink) 6%,transparent);stroke:var(--mute)"/>
                  <rect x="20" y="3.5" width="13" height="5" rx="2" style="fill:none;stroke:var(--mute)"/>
                }
                @case ('copy') {
                  <circle cx="5" cy="8" r="3" style="fill:var(--t-employee)"/><circle cx="33" cy="8" r="3" style="fill:var(--t-employee)"/>
                  <path d="M5 8Q19 -4 33 8" style="fill:none;stroke:var(--acc);stroke-width:1.5;stroke-dasharray:3 2.5"/>
                }
                @case ('ring') {
                  <circle cx="10" cy="6" r="3.5" style="fill:var(--t-project)"/><circle cx="10" cy="6" r="5.3" style="fill:none;stroke:var(--t-project);stroke-width:1.6;opacity:.5"/>
                  <circle cx="28" cy="6" r="3" style="fill:var(--t-employee)"/><circle cx="28" cy="6" r="5" style="fill:none;stroke:var(--acc);stroke-width:1.2"/>
                }
                @case ('dim') {
                  <circle cx="8" cy="6" r="3" style="fill:var(--t-employee)"/><circle cx="19" cy="6" r="3" style="fill:var(--t-employee);opacity:.2"/>
                  <circle cx="30" cy="6" r="3" style="fill:var(--t-employee);opacity:.2"/>
                }
                @case ('task') {
                  <line x1="2" y1="6" x2="24" y2="6" style="stroke:var(--t-epic);stroke-width:4.5"/>
                  <rect x="24" y="1" width="13" height="10" rx="5" style="fill:var(--panel);stroke:var(--s-prog)"/>
                }
                @case ('tile') {
                  <path d="M10 6V1A5 5 0 0 1 14.8 7.3Z" style="fill:var(--s-prog)"/><path d="M10 6 14.8 7.3A5 5 0 1 1 10 1Z" style="fill:var(--s-done)"/>
                  <path d="M28 6V2.5A3.5 3.5 0 1 1 24.6 6.9Z" style="fill:var(--s-todo)"/><path d="M28 6 24.6 6.9A3.5 3.5 0 0 1 28 2.5Z" style="fill:var(--s-blocked)"/>
                  <circle cx="10" cy="6" r="2.1" style="fill:var(--panel)"/><circle cx="28" cy="6" r="1.5" style="fill:var(--panel)"/>
                }
                @case ('sbar') {
                  <rect x="2" y="2" width="11" height="3.5" style="fill:var(--s-done)"/><rect x="13" y="2" width="9" height="3.5" style="fill:var(--s-prog)"/>
                  <rect x="22" y="2" width="5" height="3.5" style="fill:var(--s-blocked)"/><rect x="27" y="2" width="9" height="3.5" style="fill:var(--s-todo)"/>
                  <line x1="2" y1="9" x2="30" y2="9" style="stroke:var(--mute);stroke-width:1.5"/>
                }
                @case ('more') {
                  <circle cx="4" cy="6" r="2.6" style="fill:var(--s-prog)"/><circle cx="11" cy="6" r="2.6" style="fill:var(--s-todo)"/>
                  <text x="16" y="9.5" style="font-size:9px;font-weight:700;fill:var(--acc)">+N</text>
                }
                @case ('cell') {
                  <rect x="2" y="1" width="10" height="10" rx="2" style="fill:color-mix(in srgb,var(--acc) 20%,var(--bg))"/>
                  <rect x="14" y="1" width="10" height="10" rx="2" style="fill:color-mix(in srgb,var(--acc) 50%,var(--bg))"/>
                  <rect x="26" y="1" width="10" height="10" rx="2" style="fill:color-mix(in srgb,var(--acc) 90%,var(--bg))"/>
                }
                @case ('blk') {
                  <rect x="2" y="1" width="10" height="10" rx="2" style="fill:color-mix(in srgb,var(--acc) 50%,var(--bg))"/><circle cx="9.5" cy="3.5" r="1.8" style="fill:var(--s-blocked)"/>
                }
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
  protected key = computed(() => this.store.view() === 'map' ? (this.store.routeActive() ? 'route' : 'map')
    : this.store.view() === '3d' && this.store.plane() !== null ? (this.store.plane() === this.store.meta()?.taskLayer ? '3dt' : '3dp') : this.store.view());
  protected rows = computed(() => LEG[this.key()]);
  protected name = computed(() => NAME[this.key()]);
  protected cats = CATS; protected catn = CATN;
  protected types = computed(() => Object.entries(this.store.meta()?.types ?? {}).map(([key, t]) => ({ key, name: t.name })));
}
