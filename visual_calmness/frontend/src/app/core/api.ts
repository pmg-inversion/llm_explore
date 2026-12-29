import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Around, Details, GraphDump, Meta, Plex, Rollup, Route, TaskMeta, TaskPage, TaskPlane, TaskQuery, TaskSummary } from './models';

/** REST client. Focus and details answers are cached and can be prefetched on hover, so a click switches instantly. */
@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  private cache = new Map<string, Promise<unknown>>();

  private get<T>(url: string, cache = true): Promise<T> {
    const hit = cache ? this.cache.get(url) : undefined;
    if (hit) return hit as Promise<T>;
    const p = firstValueFrom(this.http.get<T>(url));
    if (cache) {
      this.cache.set(url, p);
      p.catch(() => this.cache.delete(url));
    }
    return p;
  }

  meta() { return this.get<Meta>('/api/meta'); }
  graph() { return this.get<GraphDump>('/api/graph', false); }
  plex(id: string) { return this.get<Plex>(`/api/nodes/${encodeURIComponent(id)}/plex`); }
  details(id: string) { return this.get<Details>(`/api/nodes/${encodeURIComponent(id)}`); }
  around(id: string, depth: number) { return this.get<Around>(`/api/nodes/${encodeURIComponent(id)}/around?depth=${depth}`); }
  route(from: string, to: string) {
    return this.get<Route>(`/api/route?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  }

  /* Jira tasks: never cached here, a sync or the time window changes them */
  taskMeta() { return this.get<TaskMeta>('/api/tasks/meta'); }
  rollup(win: number) { return this.get<Rollup>(`/api/tasks/rollup?window=${win}`, false); }
  taskSummary(id: string, role: string, win: number) {
    return this.get<TaskSummary>(`/api/tasks/summary?entity=${encodeURIComponent(id)}&role=${role}&window=${win}`, false);
  }
  taskPlane(grouping: string, role: string, win: number, q = '') {
    return this.get<TaskPlane>(`/api/tasks/plane?grouping=${grouping}&role=${role}&window=${win}${q ? '&q=' + encodeURIComponent(q) : ''}`, false);
  }
  tasks(q: TaskQuery) { return firstValueFrom(this.http.post<TaskPage>('/api/tasks/query', q)); }

  async saveNotes(id: string, notes: string): Promise<Details> {
    const d = await firstValueFrom(this.http.put<Details>(`/api/nodes/${encodeURIComponent(id)}/notes`, { notes }));
    this.cache.set(`/api/nodes/${encodeURIComponent(id)}`, Promise.resolve(d));
    return d;
  }
}
