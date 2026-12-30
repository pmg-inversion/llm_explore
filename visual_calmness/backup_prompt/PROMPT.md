# Prompt: build "Plexus", an entity graph of a software company

> Give this whole file to a coding agent (Claude Code or similar) in an empty repository. Put the
> `sample/` folder next to it, at `tools/sample/` in the new repository. It is the seeded data
> generator, and it produces test data identical to the reference build. Put the `e2e/` folder
> anywhere; it is the debugging and verification harness. **`examples/` is the visual reference**:
> stills and clips of the interface in motion (section 1.1). Section 13 gives the build order.
> Section 12 says when the work is done.

---

## 0. Your role and how to work

You are building a complete, runnable product, not a sketch. Work in milestones (section 13). After
each one, build it, run it and check it in a real browser (section 11) before going on. Keep
these three in step all the time:

1. **`mockup/index.html`**: a single-file prototype with no server, holding the full sample data. It
   is the debugging layout and the visual reference. Change the look here first, then port it.
2. **The Angular app** (`frontend/`): the same UI against the real API.
3. **The Spring Boot API** (`backend/`): the same algorithms as the mockup, in Java.

If the mockup and the app disagree, that is a bug. Comments in both name the other ("keep in step
with mockup/index.html").

---

## 1. What the product is

**Plexus** is a TheBrain-style browser of *what the company builds and who knows what*:
products, components and modules, subject areas, employees, departments and teams, projects,
epics and milestones, clients and platforms, and the links between them. It also covers the
**Jira tasks** behind those links. The data comes from four integrations: the corporate DB, Jira,
GitLab and Confluence. On first start the app loads a fictional sample company of realistic size
("Northstar Software").

Typical questions it answers in one or two clicks:

- Who supports the Tariff Engine?
- Is the Scheduler a single point of failure?
- Which clients does epic X affect?
- How is Ivan Petrov connected to Northwind Telecom?
- What is blocked in the PostgreSQL port, and who holds it?

### Design direction: "Cards"

The look is called **Cards**: neat, light, fast and calm.

- **Cards:** white cards with a coloured icon tile on a warm light-grey background.
- **Type:** Nunito everywhere.
- **Motion:** soft shadows and short animations.
- **Theme:** dark mode through `light-dark()`.
- **Device:** desktop first, but it must work on a phone.
- **Calm:** never flash content from the previous view when switching views. Each view owns its
  DOM and is destroyed on switch.

These design choices were tried and rejected, so do not build them:

- a force-directed "network" view (unusable at this size);
- other visual styles ("Atlas", "Line", "Night").

### 1.1 Visual reference: match it

`examples/README.md` is a gallery of the reference build at 1440 × 880:

- **21 stills** (`examples/static/`): every view, the planes, the task list, the catalogue, the dark theme and a phone.
- **10 clips** (`examples/motion/`, GIF and MP4): re-centring, peek, task links with the role filter, map tracing and routes, the 3D stack, a layer plane with its groupings, the task plane, the matrix, the task list, and view switching.

Look at the gallery **before** writing any UI, and compare your build with it at every UI milestone, motion included. Record
your build with `e2e/record.mjs` and put the two clips side by side. Where this prompt and the
pictures disagree, the prompt wins and the pictures are out of date. The phone still shows a known weakness; do not copy it.

The motion to reproduce, with timings:

| What | How it moves |
|---|---|
| Focus re-centre | One tween of every card, 360 ms, ease-out cubic `1-(1-k)^3`. Cards that stay glide; new cards grow out of the old centre position; leaving cards fade and are then removed. The lines are redrawn every frame. |
| Peek | Opens after resting 260 ms on a card. Peek cards fade in one after another, 18 ms apart (`animation-delay`); the rest of the view fades to 30 %. |
| Group labels | Fade in over 0.45 s. |
| Map hover | Instant: the route turns blue and the rest dims to about 20 %, with a 0.15 s opacity transition. |
| 3D stack | Turns slowly on its own until the first drag; a drag rotates it, the wheel zooms. |
| Layer plane in and out | 650 ms: the plane flies from its place in the stack to the front and flattens. Entities fly from their dots in the stack into their boxes; tasks fly from their epic's pie. Leaving reverses it. |
| Task plane zoom | Past a zoom threshold, each box's task dots give way to one status bar. |
| Reduced motion | `prefers-reduced-motion` makes every tween instant. |

---

## 2. Stack and repository layout

| Path | What |
|---|---|
| `mockup/index.html` | Single-file prototype: inline CSS and JS, sample data between `/* @sample-data:begin … */` and `/* @sample-data:end */` markers, no build, no server, opens from `file://`. |
| `backend/` | **Spring Boot 4.1.x, Java 21**, Maven, `spring-boot-starter-webmvc`, `-jdbc` (JdbcClient, no JPA), `-flyway` + `flyway-database-postgresql`, `-actuator`, `-validation`, PostgreSQL driver. Package `com.plexus`. |
| `frontend/` | **Angular 22**: standalone components, **signals**, **zoneless**, no router needed, no UI library. Built with `@angular/build`, served by **nginx 1.29-alpine**, which also proxies `/api`. |
| `docker-compose.yml` | `db` (postgres:17-alpine, healthcheck `pg_isready`), `backend` (port **8091**→8080, healthcheck on `/actuator/health`), `frontend` (port **8090**→80, depends on a healthy backend). Named volume `pgdata`. |
| `tools/sample/` | `core.mjs` (hand-made core) and `generate.mjs` (seeded generator). They write the mockup's data block, `backend/src/main/resources/db/sample/sample-data.sql` and `sample-tasks.sql`. |
| `README.md` | Views, Jira tasks, groupings table, run, API table, connectors table, "how it works", "not done yet". |

Docker images:

- **Backend:** a multi-stage build, `maven:3.9-eclipse-temurin-21` then `eclipse-temurin:21-jre`. It runs as a non-root user with `-XX:MaxRAMPercentage=75`. The unit tests run during the image build.
- **Frontend:** `node:22-alpine` runs `npm ci && npx ng build`, then nginx serves `dist/frontend/browser`.

nginx config (this matters):

```nginx
location /api/ {
    proxy_pass http://backend:8080;
    proxy_set_header Host $http_host;   # WITH the port, or Spring's CORS check rejects same-origin POST/PUT with 403
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
location ~* \.(js|css|woff2?|ico)$ { expires 1y; add_header Cache-Control "public, immutable"; }
location / { add_header Cache-Control "no-cache"; try_files $uri $uri/ /index.html; }
```

Also enable gzip for css, js, json and svg. For development, `frontend/proxy.conf.json` proxies `/api` to
`http://localhost:8091`. The backend allows CORS from `http://localhost:4200` (`PLEXUS_CORS_ORIGINS`) for
the GET, POST, PUT and DELETE methods.

---

## 3. Domain model

### 3.1 Entity types and layers

There are seven layers, top to bottom. Layer 3 holds **no entities**; it is the Jira tasks layer.

| Layer | Name | Types (id: display name, source text) |
|---|---|---|
| 0 | Organisation | `dept`: Department, "HR org structure" |
| 1 | People | `employee`: Employee, "HR / LDAP · Jira · GitLab" |
| 2 | Projects and epics | `project`: Project, "Jira project" · `epic`: Epic / milestone, "Jira" |
| 3 | **Jira tasks** | (none; `Meta.TASK_LAYER = 3`, sent as `taskLayer` in `/api/meta`) |
| 4 | Products and components | `product`: Product, "Corporate DB · products" · `component`: Component, "Corporate DB · Jira component · GitLab repository" |
| 5 | Subject areas and platforms | `domain`: Subject area, "Confluence space" · `env`: Platform, "Corporate DB · platforms" |
| 6 | Clients | `client`: Client, "Corporate DB · CRM" |

The order of `TYPES` is the canonical type order. It is also used to sort cells inside a plane box.

### 3.2 Link types

`parent` is the hierarchy (src = parent, dst = child). Every other type is *lateral*. Each lateral
type has a label for each direction, read from the src end and from the dst end:

| type | from src | from dst | typical src → dst |
|---|---|---|---|
| supports | Supports | Supported by | employee → component / product |
| knows | Knows | Known by | employee → domain / env |
| works | Works on | Team | employee → project / epic |
| changes | Changes | Changed by | epic → component |
| runs | Runs on | Runs here | component / client → env |
| area | Subject area | Components | component → domain |
| uses | Uses | Used by | client → product |
| client | Projects | Client | client → project |
| target | Target platform | Targeted by | project / epic / client → env |
| covers | Covers | Covered by | (support) project → product |
| needs | Needs | Needed for | milestone epic → epic |

`confidence` is 0 when the link is asserted, and 1–100 when it was **inferred** from GitLab or Jira
activity. Inferred links are drawn **dashed** and show their percentage. `origin` is `imported`,
`inferred` or `manual`. A manual link always wins and is never overwritten by a sync. A sync never
overwrites notes.

The relation text between two adjacent entities u and v, read from u: "contains" or "part of" for a
parent link, otherwise the lower-cased label for that direction.

### 3.3 Attributes

Attributes have multiple values and are used for grouping (`node_attr`):

| Entity | Attributes |
|---|---|
| employee | `role` (Development, Testing, Analysis, DevOps, DBA, Data, Support, Design, Documentation, Management), `location` |
| project | `status` (Active, In progress, Planned, On hold, Done) |
| epic | `status`, `quarter` ("2027 Q1") |
| component | `stack` (Java, Kotlin, TypeScript, Python, C#, Go, PL/SQL); a module without one inherits its parent component's |
| client | `industry`, `region` |

### 3.4 Database (Flyway)

**`V1__schema.sql`** creates the extension `pg_trgm` and three tables:

```sql
create table node (id text primary key, type text not null, title text not null, sub text not null default '',
  notes text, source text not null default 'manual', external_id text, email text, login text,
  updated_at timestamptz not null default now());
create unique index node_source_external on node (source, external_id) where external_id is not null;
create index node_type on node (type);
create index node_email on node (lower(email));
create index node_title_trgm on node using gin (lower(title) gin_trgm_ops);

create table edge (id bigserial primary key,
  src text not null references node(id) on delete cascade, dst text not null references node(id) on delete cascade,
  type text not null, confidence smallint not null default 0, origin text not null default 'imported',
  source text not null default 'manual', valid_from date, valid_to date,
  updated_at timestamptz not null default now(), unique (src, dst, type));
create index edge_src on edge(src);
create index edge_dst on edge(dst);

create table sync_run (id bigserial primary key, source text not null, started_at timestamptz not null default now(),
  finished_at timestamptz, status text not null default 'running', nodes int not null default 0,
  edges int not null default 0, message text);
```

**`V2__node_attributes.sql`**:

```sql
create table node_attr (
  node_id text not null references node(id) on delete cascade,
  key text not null, value text not null,
  primary key (node_id, key, value));
create index node_attr_key_value on node_attr (key, value);
```

**`V3__tasks.sql`**:

- `task_status(name primary key, category check in (todo, prog, review, blocked, done))`, seeded with:
  - todo: Backlog, To Do, Open, Selected for development, Reopened
  - prog: In Progress, In Development
  - review: Code Review, In Review, In Testing, Ready for QA, QA
  - blocked: Blocked, On Hold, Waiting for customer
  - done: Done, Closed, Resolved, Won't Do

  A status missing from this table falls back to Jira's status category: new → todo, indeterminate → prog, done → done.
- `task(key primary key, project_id → node on delete set null, epic_id → node on delete set null (null = no epic), title, type default 'Task', status, jira_category check in (new, indeterminate, done), priority, sprint, created_at, updated_at, resolved_at, synced_at default now())`, with indexes on `updated_at`, `epic_id` and `project_id`.
- `task_link(task_key → task on delete cascade, entity_id → node on delete cascade, role check in (assignee, tester, reporter, component), primary key (task_key, role, entity_id))`, with an index on `(entity_id, role)`.
- `task_sync(source primary key, high_water timestamptz, last_full timestamptz)`.

---

## 4. Backend

### 4.1 The in-memory graph snapshot

`Graph` is an **immutable snapshot** of every node, edge and attribute. It holds:

- `parents`, `children` and `lateral` (Lat = id, type, dir 0/1, confidence) per id;
- `adj` (neighbour sets) and `byPair` (`u|v` → edge, in both directions);
- `byEmail` and `byLogin`, lower-cased.

`GraphService` holds it in an `AtomicReference`. It swaps in a new snapshot after every write (notes,
links, sync), so readers never block. Each query is a few map lookups (about 15 ms end to end
through nginx).

The queries:

- **`search(q, limit≤100)`**: matches anywhere in title + sub + type name, ignoring case. Prefix matches on the title come first, then by layer, then by title.
- **`plex(id)`** (Focus): parents, then children, then lateral groups keyed by the label as seen from the
  focus (an item is `{id, t, c}`), then siblings (other children of the parents). An id that is already shown is never
  repeated. If there are more than 12 siblings, keep the **12 most-linked** and return `siblingTotal`.
- **`details(id)`**: node, typeName, notes, sourceText, parents, children, lateral groups with confidence, and an **insight**:
  - component: "Single point of failure. " when ≤1 supporter (warn = true), then "N people support this. Runs on A and B."
  - epic: "Impact: changes N product(s) used by <clients>." (null if no clients)
  - employee: "N project items · supports M components · some skills inferred from GitLab"
  - product: "N components and modules · M clients"
- **`around(id, depth 1|2, hub=10)`** (Map):
  - Depth 1 is the direct neighbours.
  - Depth 2 adds second-step candidates, ranked by how many first-step neighbours reach them, up to **60** entities in all. First-step neighbours with more than `hub` links are not expanded, and are counted as "busy hubs".
  - Links run only between distance levels that differ by 1.
  - Columns are by layer, with headings like "People · 12".
  - Hint example: "Tariff Engine: 16 direct links, 36 more at two steps (7 busy hubs not expanded). Hover to trace the route, click to refocus."
- **`route(from, to, skip)`** (Map, route mode):
  - A BFS over `adj` of at most **6** steps that collects **all shortest routes** (predecessor lists).
  - It never passes *through* the skip ids (`plexus.path-skip-ids`, default `co,xdb`), unless the skip id is the target.
  - Columns are Start, Step i, Target. The route count is computed with DP.
  - Each link carries `u → v` along the route and its relation label.
  - Hint example: "Ivan Petrov → Northwind Telecom: 3 steps, 3 routes (organisation and platform roots skipped)."
  - A failed route returns `none` and "No connection within 6 steps between A and B."
- **`resolve(type, name)`**: matches with `norm()`, which lower-cases and strips everything except letters and digits ("tariff-engine" = "Tariff Engine").
- **`byExternal(type, externalId)`**, `byEmail` and `byLogin`: used to resolve identities during a sync.

### 4.2 Graph API

| Method and path | Returns |
|---|---|
| `GET /api/meta` | `{types, layers, links, taskLayer}` |
| `GET /api/graph` | `{nodes:[{id,type,title,sub}], edges:[{s,d,t,c}], attrs:{id:{key:[values]}}}`, compact; the 3D view, planes, catalogue and peek use it |
| `GET /api/search?q=&limit=20` | `NodeRef[]` |
| `GET /api/nodes/{id}` | Details |
| `GET /api/nodes/{id}/plex` | Plex |
| `GET /api/nodes/{id}/around?depth=1\|2` | Around `{columns, links, dist, hint}` |
| `GET /api/route?from=&to=` | Route `{none, columns, links, steps, routes, hint}`; from = to → 400 |
| `PUT /api/nodes/{id}/notes` | `{notes}`: a blank value is stored as null; returns Details |
| `POST /api/links` | `{src,dst,type}`, stored as a manual link; an unknown type → 400; returns Details of src |
| `GET /api/sync`, `POST /api/sync/{source}` | Connector status with the last run; run one connector now |

Errors go through a `@RestControllerAdvice` that returns `ProblemDetail`:
`NoSuchElementException` → 404 and `IllegalArgumentException` → 400.

### 4.3 The Jira tasks layer: the key idea

There are far too many tasks to draw one by one, so **tasks are not entities**. They live in their own
cache and are **counted onto the links between the entities they touch**:

- a person and a container, once for each role;
- a component and a container;
- a product and a container.

A task's **container** is its epic, or its project when it has no epic.

Counts are always `int[5]` ("V5"), in the fixed order **todo, prog, review, blocked, done**. The labels are
To do, In progress, Review / test, Blocked and Done. Roles are `a` (assignee), `t` (tester) and
`r` (reporter).

**Window** values:

- `0`: open tasks only.
- `n`: open tasks plus those resolved in the last n days.
- `-1`: all tasks.

The UI offers 0, 30, 90 and -1; the **default is 30**.

`TaskIndex` is an immutable snapshot like `Graph`. `TaskService` holds it in an AtomicReference and
rebuilds it after each task sync and on `@Scheduled` every `plexus.tasks.refresh` (PT6H), so that the
"days ago" values stay true. `Task` is a record with:

- key, project, epic, title, type, status, cat, prio (1 Highest … 4 Low);
- assignee, tester, reporter, components, sprint;
- created, updated, resolved;
- `container()`, `person(role)` and `done()`.

Queries, all one pass:

- **`rollup(window, graph)`** is memoised per window. It produces rows `{a, b, r, v}`, where r is one of:
  - `a`, `t` or `r`: person → container;
  - `comp`: component → container;
  - `prod`: product (the first product above the component) → container;
  - `tot`: container → itself.

  It also returns `total`. For the sample there are a few thousand rows, which the client keeps whole.
- **`scope(entity, role)`** selects tasks by the entity's type:

  | Type | Tasks selected |
  |---|---|
  | employee | the person in that role |
  | dept | every employee below it, in that role |
  | epic | container = the epic |
  | project | the task's project = the project |
  | client | the projects linked to the client by `client` links |
  | component | the component and its sub-components, by the tasks' components |
  | product | its components (`compsFor`) |
  | env | the components that `runs` on it or its descendants (`compsFor`) |
  | domain | the components linked by `area` to it or its descendants (`compsFor`) |
- **`urgent()` ordering**: category blocked (0) → prog (1) → review (2) → todo (3) → done (10), then priority,
  then days since updated (or resolved, for done tasks), then key in **natural order**.

  The natural order ignores case and compares digit runs by value, ignoring leading zeros. So PGP-9 < PGP-10,
  and "2026 S3" < "2026 S26".
- **`summary(entity, role, window)`** (the panel's Jira card) returns `{id, total, v, roles, people, epics}`:
  - `roles`: for people and departments only, one row for each of a, t and r.
  - `people`: the 6 busiest people in that role; not for employees.
  - `epics`: the 5 busiest containers; not for departments or epics.

  Each count is `{id, n, open}`.
- **`page(scope?, role, container?, keys?, cat?, q?, window, page, size≤200)`** returns `{total, v, page, size, items}`:
  - `container` is an *exact* match.
  - `q` matches a lazily cached lower-case text made of the key, title, status, category label, type, sprint, and the names of the people and components.
  - `v` counts the whole list **before** the category filter, so the UI can offer the counts as filter chips.
- **`plane(grouping, role, window, q?)`** is the task plane: a tree of boxes.

  Each box is `{key, ent, label, n, cats, icats, items, full, more, list}`:
  - `key`: an entity id, `=label` or `~` (none);
  - `ent`: the entity id, when the box is one;
  - `items`: the first **CAP = 40** tasks, most urgent first;
  - `full`: every task key of the box;
  - `more` = |full| − |items|;
  - `cats`: status counts of the box and everything below it;
  - `icats`: status counts of its own tasks only.

  The plane returns `tasks` (a map of the `TaskView`s shown) and `matches`. When `q` is given, matching tasks come **first** in every box.

  Groupings (a task may sit on several paths, for example with two components):

  | id | label | path(s) of a task | cap | order / "none" label |
  |---|---|---|---|---|
  | epic | Project → epic | [project, epic] or [project, "=No epic"] | 40 | biggest first |
  | status | Status (**board**) | ["=category label", "=Jira status"] | **12** | To do, In progress, Review / test, Blocked, Done |
  | people | People | department chain (root dropped) → person, in the role | 40 | biggest first; none = Unassigned / No tester / No reporter |
  | comp | Component | product → component → module, for each component | 40 | none = No component |
  | tech | Technology | ["=stack"] for each component (inherited by modules) | 40 | none = Not recorded |
  | sprint | Sprint | ["=sprint"] | 40 | label **descending** (natural order); none = No sprint (backlog) |
  | age | Age | Updated this week (≤7 days), Updated 1–4 weeks ago (≤30), Stale: 1–3 months (≤90), Stale: over 3 months, Closed | 40 | that order |

  Siblings sort with `~` last, then by the listed order, then biggest first (when there is no order), then by
  label in natural order. Done tasks are part of every grouping only while the window includes them.

Task API (`role` must be a, t or r, `window` ≥ −1, `cat` must be one of the five; otherwise → 400; an unknown entity or task → 404):

| Method and path | Returns |
|---|---|
| `GET /api/tasks/meta` | `{categories:[{id,label}], statuses:{name:cat}, total, windows:[0,30,90,-1], jiraUrl}`; jiraUrl is the Jira base URL without a trailing slash, or null |
| `GET /api/tasks/rollup?window=30` | Rollup `{window, total, rows}` |
| `GET /api/tasks?scope=&role=a&container=&keys=a,b&cat=&q=&window=30&page=0&size=50` | TaskPage |
| `POST /api/tasks/query` | the same fields as JSON (for long `keys` lists from "+N more") |
| `GET /api/tasks/{key}` | TaskView `{key,title,type,status,cat,prio,c,p,a,t,r,comps,sprint,created,updated,resolved}`; the dates are whole **days ago**, and resolved is null while the task is open |
| `GET /api/tasks/summary?entity=&role=&window=` | Summary |
| `GET /api/tasks/groupings` | `[{id,label}]` |
| `GET /api/tasks/plane?grouping=epic&role=a&window=30&q=` | Plane `{grouping,label,board,cap,total,groups,root,tasks,matches}` |
| `POST /api/tasks/reload` | Rebuilds the index; returns `{tasks: n}` |

### 4.4 Sync and connectors

`Connector` (feeds the graph) has `source()`, `enabled()` and `fetch(Graph current) → Batch(nodes, edges)`.
`TaskSource` (feeds the task cache) has `source()`, `enabled()` and `sync(Graph) → Result(stored, links, removed, message)`.

`SyncService` runs a connector in four steps: fetch outside a transaction, upsert inside one, record a
`sync_run`, then swap in a new snapshot. It does the same for task sources, swapping in a new task
snapshot. The cron is `PLEXUS_SYNC_CRON` (a Spring cron; `-` turns it off). Every connector is off until
it is enabled.

- **Jira** (`jira`): projects and their epics.
  - An epic's Jira components become `changes` links to the components with the same name.
  - An epic's assignee becomes a `works` link, matched by e-mail.
- **Jira tasks** (`jira-tasks`):
  - It reads every issue of the projects except epics, through REST v3 search.
  - It is incremental: JQL `updated >= high_water − 1 day`, because JQL dates have minute precision in the user's time zone.
  - Every `full-every-days` (7) days it does a full pass and deletes tasks Jira no longer returns.
  - The fields `tester-field`, `sprint-field` (`customfield_10020`) and `epic-field` (`parent`) are configurable. It also parses the server format `name=…` of sprints.
  - It matches people by e-mail and components by name.
  - It needs the `jira` connector to have created the projects and epics first.
- **GitLab**:
  - It matches repositories to components by name.
  - An author with **≥3 merged MRs in 180 days** gets an inferred `supports` link. Its confidence grows with the MR count.
  - It matches people by GitLab username = `login`.
- **Confluence**:
  - Each space becomes a subject area.
  - A component is linked to a space when a page in that space carries the component's name as a label.
- **Corporate DB**: one JDBC SQL query each for products, components (with modules), departments, employees (with e-mail and login), clients,
  client↔product and component↔platform. The queries live in `application.yml` under
  `plexus.connectors.corpdb.queries`, and **the column names are the contract**.

Configuration is a `@ConfigurationProperties(prefix="plexus")` record: `sampleData`, `pathSkipIds`,
`hubThreshold` (10), `corsOrigins` and `connectors{jira{…, tasks{enabled,jql,testerField,sprintField,epicField,fullEveryDays}}, gitlab{…, windowDays 180, minMergeRequests 3}, confluence, corpdb{…, queries}}`.
Every secret comes from an environment variable: `JIRA_URL`, `JIRA_USER`, `JIRA_TOKEN`, `JIRA_PROJECTS`, `JIRA_TASKS_ENABLED`, `JIRA_TASKS_JQL`,
`JIRA_TESTER_FIELD`, `JIRA_SPRINT_FIELD`, `JIRA_EPIC_FIELD`, `GITLAB_*`, `CONFLUENCE_*`, `CORPDB_*`, `DB_URL`, `DB_USER`, `DB_PASSWORD`,
`PLEXUS_SAMPLE_DATA`. Docker passes them through from a git-ignored `.env` file.

**SampleDataLoader** (an `ApplicationRunner`):

1. If `sample-data` is on and `node` is empty, run `db/sample/sample-data.sql`.
2. If `task` is empty and node `jpg` exists, run `db/sample/sample-tasks.sql`. This way an older database also gets the tasks.
3. Then reload the graph and the task index.

---

## 5. Frontend: shell and shared state

### 5.1 Layout

- **Header** (wraps on narrow screens), left to right:
  - The brand: an SVG of a node with 4 spokes, **Plexus** in bold, and "entity graph" in muted text.
  - Search: type-ahead over every entity on the client, with a "Ctrl K" shortcut, a listbox and arrow keys.
  - A **Browse all** button.
  - A segmented control for the views: **Focus · Map · 3D layers · Matrix**.
  - The **Tasks** selects:
    - Role: as assignee, as tester, as reporter.
    - Window: open, open + 30 days, open + 90 days, all.
  - An **Advanced** checkbox, visible only in Focus.
- **Main** is a grid: `minmax(0,1fr) 340px`.
  - Left: `#stage`, the view, with these overlays:
    - `#crumbs` with **← Back** and the last 4 history entries, in Focus and 3D;
    - `#hint`, one line at the bottom that every view writes into;
    - the task list popover `#tpop`.
  - Right: `#panel` with the **legend** ("How to read this view", a `<details>`; folded by default under 860 px), then the **details panel**.
- **Browse dialog**: a modal with a catalogue of every entity in columns by layer, a filter box, and a close button (Esc also closes it). Its two modes are "go" (select an entity) and "route" (pick a route target).

### 5.2 State (signals)

`GraphStore` holds the following state:

- `meta`, `ready`, `error`, and `version` (bumped after each reload);
- the maps `nodes`, `adj`, `par`, `ch`, `lat`, `attrs` and `pair`;
- `focus`, `view`, `adv`, `mapMode` (1|2, default 2), `routeTarget`, `history` (≤40), `hint` and `browse`;
- `legendOpen`, `plane` (the layer brought forward as a plane, or null) and `groupBy` (the grouping per layer).

Persistence:

- The store state is saved to localStorage under `plexus`. **Never write the state before it has been read back.**
- The first focus is the saved one, else `ctar` (Tariff Engine), else the first component.
- `go(id)` pushes to history, `back()` pops it, and Alt+Backspace also goes back.

`TaskStore` holds the following:

- `role` (default `a`) and `win` (default 30), persisted under `plexus-tasks`;
- the rollup for the current window, turned into lookups: `R[role]: person → container → V5`, `byC[role]: container → person → V5`,
  `comp: component → container → V5`, `prod: product → container → V5` and `tot: container → V5`;
- `contsOf(project)`: the project itself (its tasks with no epic) plus its epics;
- `taskLinks(entity)`: who or what the entity is tied to through tasks, busiest first;
- `open(title, query, sub?)`: opens the task list;
- `jiraLink(key)`: `${jiraUrl}/browse/${key}`.

The rollup refetches when the window changes or the graph reloads.

`Api` caches `plex` and `details` answers, and **prefetches an entity's plex and details on hover** over its card,
so a click re-centres within about 50 ms. Task answers are never cached.

### 5.3 Look (CSS tokens; copy them exactly)

```css
:root{color-scheme:light dark}
:root{--f:'Nunito',system-ui,sans-serif;
--bg:light-dark(#f3f1ed,#16161a);--ink:light-dark(#22252b,#ecebef);--mute:light-dark(#6c6f76,#9d9ca6);
--line:light-dark(#e3dfd8,#2a2a31);--panel:light-dark(#fff,#202027);--edge:light-dark(#cdc6ba,#46454f);--acc:light-dark(#4f7fe0,#7fa4f5);
--t-dept:light-dark(#7d879c,#a9b2c6);--t-employee:light-dark(#4f7fe0,#7fa4f5);--t-project:light-dark(#e09a2d,#f2b65a);
--t-epic:light-dark(#d9704f,#f0957a);--t-product:light-dark(#cc4459,#f27a8c);--t-component:light-dark(#e07f72,#f5a397);
--t-domain:light-dark(#36976f,#62c39a);--t-env:light-dark(#7d63d6,#a691f0);--t-client:light-dark(#3c4250,#c9ccd6);
--s-todo:light-dark(#aaa498,#6f6e79);--s-prog:light-dark(#4f7fe0,#7fa4f5);--s-review:light-dark(#2b9fb1,#58c4d4);
--s-blocked:light-dark(#d9443c,#f0736b);--s-done:light-dark(#63a978,#80c896)}
.t-<type>{--c:var(--t-<type>)}   /* every entity element sets --c from its type */
body{background:var(--bg);color:var(--ink);font:16px/1.45 var(--f)}
/* a card */
.n{position:absolute;display:flex;align-items:center;gap:7px;background:var(--panel);border-radius:12px;padding:6px 12px 6px 6px;
   font-weight:600;font-size:14px;white-space:nowrap;max-width:var(--nw);
   box-shadow:0 1px 2px rgb(0 0 0/.07),0 4px 14px rgb(0 0 0/.07)}
.n .ic{width:26px;height:26px;padding:5px;border-radius:8px;color:var(--c);background:color-mix(in srgb,var(--c) 17%,transparent)}
.n:hover{box-shadow:0 0 0 2px var(--c),0 6px 18px rgb(0 0 0/.1)}
.n.focus{font-size:18px;font-weight:800;padding:12px 20px 12px 12px;border-radius:16px;box-shadow:0 0 0 2px var(--c),0 10px 30px rgb(0 0 0/.14)}
.n.focus .ic{width:40px;height:40px;padding:9px;border-radius:11px}
```

The rest of the style:

- Every entity type has a line-art SVG icon.
- Touch targets are at least 44 px high.
- Floating panels use radius 14px and a soft shadow.
- `:focus-visible` shows an accent outline.
- `prefers-reduced-motion` turns off the tweens.

---

## 6. The views

### 6.1 Focus (TheBrain-style)

The selected entity sits in the **centre** as a large card. Around it:

- **Parents** above, in rows (at y ≈ 17 % of H; at most 2 rows).
- **Children** below, in rows from about 80 % of H down.
- **Lateral groups** in a column on the **left**. Each group has a label such as "Supported by · 6".
- **Siblings** in a column on the **right**, with a label such as "Siblings" or "Siblings · 12 of 23".

Layout rules:

- A row slot is 168 px wide (118 on narrow screens), and a row is 46 px high.
- When a column is too tall (steps under 34 px), split it into two sub-columns.
- Busy entities show only what fits, most-linked first, with labels such as "Parents · 8 of 20" and "Supported by · 5 of 28".
  - Every group keeps at least 2 items.
  - The remaining room is shared out in proportion to group size.
  - The details panel always lists everything.
- Card width is `--nw`: 112 px when narrow, else clamp(120, 13 % of W, 176).

Cards:

- Each card is a plain DOM `<button class="n t-type">` with an icon, the title (ellipsis), and on the focus card a type · sub line.
- Cards are moved by **one `requestAnimationFrame` tween** (360 ms, ease-out cubic), not by Angular change detection.
- On a refocus, cards that stay glide to their new place. New cards grow out of the old focus position, and leaving cards fade out and are then removed.

Edges:

- Edges are drawn in an SVG under the cards, as curved paths coloured by the type at the far end.
- **Dashed** marks an inferred link.
- A **dotted grey** line goes to each sibling.
- **Advanced** adds thin grey links between neighbours.
- Hovering a card highlights its links in the accent colour.

Badges and peek:

- **+N badge** (top right): the card's links that are not on screen. Hovering the card, or tapping the badge, opens a **peek**:
  - the card's other links fan out around it as small dashed-edge cards (at most a dozen, then "+N more");
  - the peek stays inside the stage;
  - the rest of the view fades to 30 %.
- **Task pill** (next to the badge): the number of tasks that tie the card to the centre, with a red outline and text
  when some are blocked. Its tooltip gives the counts by status.

Task partners:

- The more tasks behind a link, the **thicker** the line.
- Partners tied to the centre **only through tasks** form their own left-column group, for example **"Task assignees · 13"** on an epic,
  or "Epics (tasks)" on a person. This group is sorted by task count.
- The header's role and window change only the task links, never the entity links.

Clicking a card focuses it; there is keyboard focus on each card.

### 6.2 Map

- **Bar:**
  - a segmented control, **Direct links | Two steps** (hidden in route mode);
  - a search box, "How is it connected to…";
  - **Pick from list** (opens Browse in route mode);
  - **Clear route**.
- **Around mode:**
  - Entities sit in columns by layer, with lane headings.
  - Rows are 52 px, and columns at least 196 px wide (220 in route mode).
  - **Barycentre passes** order each column by the mean row of its neighbours, so links cross less.
  - The focus card is bold and ringed; second-step entities are drawn at 80 % opacity.
  - **Hovering a card** traces its route(s) back to the focus in the accent colour, dims everything else, and writes one route into the hint.
- **Route mode:**
  - Columns are Start, Step 1…, Target.
  - Each line carries its relation label (an SVG text with a background-coloured stroke halo).
  - Hovering a card traces one route through it.
- The view scrolls when the content is larger than the stage.

### 6.3 3D layers

The view is drawn on a **2D canvas with a hand-rolled perspective projection**; there is no WebGL library, so it starts instantly.

The stack:

- There is one horizontal plane per layer, with spacing `SPL = 80` and the stack centred on its middle layer.
- Each layer's name is drawn at the plane's edge.
- Entities are dots in their type colour, placed by a **sunflower start**: even spacing, with siblings side by side.
- Then a short-range repulsion plus springs between linked entities settles them. There is no long-range repulsion, which would push a big layer onto its rim.

Camera and input:

- The start is `yaw .7`, `pitch .5` and `zoom 1`, with auto-rotation until the first interaction.
- Dragging rotates the stack: yaw += dx·.006, and pitch is clamped to [.08, 1.25].
- The wheel zooms, within [.5, 3].
- Faint lines show every link. The links of the selected or hovered entity are drawn in colour, and dashed when inferred.
- Only highlighted entities get a name, drawn last.
- The highlight priority is: the hovered entity, then the hovered layer, then search matches, then the selected entity.

The Jira tasks layer:

- It has one **ring-pie per container**, sized by the number of tasks and sliced by status.
- A dashed stalk runs up to the container's epic.
- The pie is named only when its epic is not named already.
- Hovering a person draws lines to their epics' pies. Hovering a pie draws lines to its people.

The layer list:

- A floating list `#lay` (250 px) sits at the top right.
- It starts with a search box, "Find in layers…", that searches across all layers, attributes included.
- Then it has one row per layer with a count. Hovering a row flies out a list of every entity in the layer, by type.
- Hovering an entity in the list names it in the hint.

The layer plane:

- **Clicking a layer's name** (on the canvas or in the list) brings that layer forward as a flat **plane**, animated over 650 ms: the plane flies from the stack to the front and flattens.
- A grouping bar `#gbar` offers that layer's groupings (6.4).
- The plane shows **boxes**, packed in shelves, holding grids of name cells. The sizes are `PC = {cw:156, ch:22, pad:9, head:26, gap:10}`.
  - Boxes nest for hierarchical groupings.
  - Each box title shows its count.
  - Entities fly in from their dot in the stack.
- An entity in several groups appears in each and is **marked ×2 / ×3**. Under the mouse, its copies are tied together with lines.
- **The selected entity is ringed thick, and the entities linked to it thin.** So selecting a project and grouping people by role shows who works on it in each role.
- Faded entities are those not under the mouse, not in the hovered group, or not matching the search.
- The plane pans (drag) and zooms (wheel). When zoomed out, only highlighted entities are named.
- The side list turns into a tree of the boxes (`#lyp`, `<details>`/`<summary>`). Opening a box zooms the plane to it.
- **Esc** or **← All layers** goes back to the stack.

### 6.4 Groupings of the entity layers (client side, in `groupings.ts` and the same list in the mockup)

A grouping gives each entity zero or more **paths of group keys**. A key is an entity id (the box is that
entity) or `=value` (an attribute value). Longer paths nest boxes. An entity with no path goes into
the group `~`, with the grouping's `none` label, sorted last.

`tree: true` groups by the layer's own hierarchy: an entity with children in the same layer becomes a box titled with that entity.

Sorting:

- A listed `order` comes first.
- Else `'alpha'`.
- Else the biggest group first.
- Ties break by label (numeric compare).

| Layer | Groupings |
|---|---|
| Organisation | Structure (tree) · Products supported (the products of the components that it and its people support; none: "No products") |
| People | Org structure (parent chain, root dropped) · Role / skill (order Development, Testing, Analysis, DevOps, DBA, Data, Support, Design, Documentation, Management) · Project (via `works`, up to the project; none "No project") · Subject expertise (`knows` → domain, nested area → section; none "No subject area") · Platform skills (`knows` → env, nested group → platform; none "No platform") · Location |
| Projects and epics | Project structure (tree) · Status (order Active, In progress, Planned, On hold, Done) · Client (none "Internal") · Product affected (products of the components its epics change, plus `covers`; none "No product") · Quarter (alpha; none "No date") |
| Jira tasks | Project → epic · Status · People · Component · Technology · Sprint · Age, **grouped by the server** (`/api/tasks/plane`) |
| Products and components | Product structure (tree) · Platform (nested group → platform; none "No platform") · Subject area (nested; none "No subject area") · Tech stack (none "Not recorded") · Clients (products only; none "No clients") |
| Subject areas and platforms | Hierarchy (tree) · Kind (type name) · Used by product (none "Not used") |
| Clients | Industry · Region · Product used (none "None") · Platform (none "Not recorded") |

### 6.5 The task plane (layer 3 brought forward)

The task plane is the same plane machinery, filled from `/api/tasks/plane`. It follows the header's role and
window. The plane search asks the server with `q`, so matching tasks come first in every box, and the hint reports the number of matches.

- Cells are task keys and titles, with a status-coloured dot.
- **"+N more"** fills the slot after a box's cells. Clicking it opens the task list with exactly the box's `full` keys, through `POST /api/tasks/query`, paged 50 at a time.
- A **status strip** runs along the top edge of each box, from `cats`.
- **Status board**: the top-level boxes are laid out as columns in their order, with at most 2 cell columns each, and a cap of 12.
- **When zoomed far out**, each box's cells become one status bar.
- Tasks fly in from their epic's pie.
- Clicking a cell opens the task list on that task, with the task expanded.
- The tasks of the selected entity are ringed.

### 6.6 Matrix (people × epics)

Each cell counts the tasks one person has in one container, in the chosen role.

Cells and axes:

- Shade = `.12 + .78·sqrt(n/max)` of the accent colour.
- A red dot in the corner means some of the tasks are blocked.
- At most the **40 busiest people** and **24 busiest containers** are shown, and the selected entity always stays.
- Rows are sorted by team, then by total; columns by project, then by total.
- Sticky headers hold the names and totals. A project column reads "<project>: no epic".
- The bar `#mxbar` shows the scope label and, when something is cut, " · the busiest 40 of N people and 24 of M epics".

The matrix follows the selection:

| Selection | Rows / columns |
|---|---|
| person | their team (the person and their siblings) |
| department or team | every employee below it |
| project or epic | the project's epics |
| client | its projects' containers |
| component, product, platform or subject area | the epics with tasks on its components (via the `comp` rollup) |

Hint and empty states:

- Hovering a cell writes to the hint: "Ivan Petrov · Port Tariff Engine to PG: 12 tasks as assignee · 4 to do, 4 in progress…. Click to list them."
- Clicking a cell opens the task list for scope = the person and container = the cell's container.
- Clicking a name selects that entity.
- The empty states explain what to select, or suggest another role or a wider window.

### 6.7 Details panel (right)

From top to bottom:

1. Type · sub, then the title in an `h2`.
2. The **insight** in a soft box (red-tinted when `warn`).
3. "Source: …".
4. The **Jira card**.
5. Parent and Children · N.
6. One section for each lateral group, "Label · N". Each item is a coloured-dot button that focuses it, and inferred items show their percentage.
7. **Notes**: shows "No notes yet." until edited, with **Edit notes**, a textarea, and **Save** / **Cancel**. Save does a PUT.

**Jira card** ("Jira tasks · open + 30 days"):

- For people and departments: one row for each role, "As assignee / tester / reporter", with the count and a status bar (`app-sbar`, a thin bar of five colours). The role in use is marked " · on links". A row with 0 is greyed out.
- For other entities: a single row, "All tasks" (" on its components" for a product, platform or subject area), with the count, the status bar and the counts by status.
- Then **"Busiest assignees"** and **"Epics"**. Each item shows "n · k open" and focuses its entity on a click. A project shown here reads "(no epic)".
- Clicking any role or all-tasks row opens the task list.
- When there are no tasks: "No tasks open." or "No tasks in this window (…)".

### 6.8 Task list popover (`#tpop`)

- **Header:** the title, then "N tasks · subtitle", and a close button that gets focus when the list opens.
- **Status chips:** "All N", then one chip for each non-empty category, with its dot and count. The chips filter on the server.
- **Rows** (most urgent first): a status dot, the **key** in bold, the title, and a small line "status · assignee (short name) or unassigned · updated 3d ago / closed 2w ago".
- **Expanded row:** a `<dl>` with:
  - Status ("· category" when the status name differs);
  - Type · priority;
  - Epic, Project, Assignee, Tester, Reporter and Components, each a button that focuses the entity;
  - Sprint ("none (backlog)");
  - Dates;
  - **Open in Jira ↗**, when the Jira URL is known.
- **Paging:** "Show 50 more of N", 50 per page.
- **Closing:** Esc closes the list but not the plane. A list belongs to the view it was opened in, so switching views closes it.

### 6.9 Legend ("How to read this view")

The legend has three parts:

1. The entity colours. They are left out on the task plane.
2. The five task status colours.
3. The line styles of the open view, as small SVG samples, with keys `focus`, `map`, `route`, `3d`, `3dp` (a layer plane), `3dt` (the task plane) and `matrix`.

Examples:

- Focus, task line: "Thicker line and a count: Jira tasks behind the link (red count: some are blocked)".
- Task plane: "At most 40 tasks per box, most urgent first; "+N more" lists the rest".

---

## 7. The debugging layout: `mockup/index.html`

This is a **single self-contained HTML file**. It opens from `file://` with no server and no build. It has every view and
feature of the app, and the **full sample data** embedded, so the layout and algorithms can be
debugged in isolation, fast, and compared side by side with the Angular build.

**Structure** (keep these ids; the e2e harness relies on them):

```
<header> .brand · .search>#q + ul#res.res · #bbtn.bt "Browse all" · .seg#views [data-v=focus|map|3d|matrix]
         · .tsel>select#trole(a|t|r) + select#twin(0|30|90|-1, default 30) · label.tog>#adv "Advanced"
<main>   section#stage: svg#edges · svg#peekE · #labels · #nodes · #peekN
                        · #map>(#mapbar>.seg#mapmode[data-m=1|2] + .search>#pq/#pres + #pbrowse + #pclear) + #mapsc>#mapin>(svg#medges + #mnodes)
                        · canvas#c3 · #gbar · #lay>(input#lq + #lyl + #lyp + ul#lres)
                        · #matrix>(#mxbar + #mxsc) · #tpop[role=dialog] · #crumbs>(#back + #trail) · p#hint
         aside#panel:   details#legend>summary+#legb · #pinfo[aria-live=polite]
#browse[role=dialog]>.bx>(.bh>h2#bt + input#bq + #bclose) + #bcols
```

**Script sections**, in this order, each starting with a `/* ---------- name ---------- */` comment:

1. types, layers, link labels
2. **sample data**, between the markers:
   - `NODES` (`id|type|title|sub|parents|key=v+v;key=v`)
   - `EDGES` (`src dst type [conf]`, `|`-separated)
   - `NOTES`
   - `STATUS_CAT`
   - `TASKS` (`key|title|type S/T/B|status|prio|container|assignee|tester|reporter|comp+comp|created|updated|resolved|sprint`; dates are days before the page was opened)
3. Jira tasks (the client-side rollup, summary, page and plane, in step with `TaskIndex.java`)
4. state (localStorage, same keys as the app)
5. Focus (plex) layout
6. Map (columns or route)
7. 3D layered view
8. 3D layer list
9. layer plane
10. task list
11. Jira card
12. Matrix
13. task filters in the header
14. details panel
15. navigation
16. peek
17. search
18. legend
19. browse
20. resize
21. boot

The mockup computes on the client everything the API computes (plex, around, route, insight, rollup,
plane), using the same rules as section 4. Inside the markers, the data is written **only** by `tools/sample/generate.mjs`.

**Debugging aids.** Put all of these in both the mockup and the app:

- `#hint` always says what the view is showing and what you can do: counts, the cut-down ("23 of 40"), match counts, and how to close.
- The legend explains every mark in the open view.
- In 3D and on the planes, hover names an entity in the hint.
- On the task plane, the hint gives the grouping, the number of boxes and the totals.

---

## 8. Test data: the same volume, deterministic

Use the provided generator as is: `tools/sample/core.mjs` and `tools/sample/generate.mjs`, copied
from `backup_prompt/sample/`. Run it with `node tools/sample/generate.mjs`. It overwrites the mockup's
`@sample-data` block (the markers must already exist), `sample-data.sql` and `sample-tasks.sql`. Change the core or the
generator, never the output.

### 8.1 How it is built

- **Seeded PRNG:** mulberry32, seed **20261228**. The output is identical on every run.
- **Core** (hand-made stories):
  - the company `co`, Northstar Software, with Development, Customer support, Quality assurance and Project office, and the teams Core platform, Billing, CRM and Data;
  - 18 named people (e1 Anna Sokolova … e18 Boris Titov; **e2 Ivan Petrov**, lead developer for billing);
  - the products Billing Suite (Tariff Engine `ctar` with the modules Tax rules and Discounts, Rating, Invoicing, Payments), CRM Hub, Data Gateway and Reporting Studio;
  - the domains Telecom billing (Tariffication, Taxation), Customer management, Data integration and Financial reporting;
  - DBMS → Oracle 19c and PostgreSQL 15;
  - the projects **PostgreSQL port 2027 (PGP, `jpg`)**, Northwind rollout (NWR), Support 2026–27 (SUP) and Rating performance (RPF), with the epics ep1–ep7 (ep6 is a milestone that needs ep4 and ep5);
  - the clients Northwind Telecom, Bluebay Energy and Arcadia Bank;
  - about 100 hand-written links (some inferred, with a confidence) and 7 notes.
- **Generated around the core:**
  - Platforms (runtimes, orchestration, messaging, more DBMSs).
  - Subject areas: 9 more areas with sections.
  - 14 more products, each with components and modules. Each component gets a stack, a DB, a runtime, an orchestration platform, sometimes Kafka or RabbitMQ, and an `area` link.
  - 3 more departments (Infrastructure and DevOps, Analytics, Product design) and 26 teams. Each team is filled to round(size × 1.3) people, with primary and secondary roles by probability, the first person as lead, and titles by role.
  - People's links by role: developers support 1–3 of their team's components; support staff support products; DBAs and DevOps know platforms; analysts know sections; some `knows` links are inferred.
  - 50 clients with industry, region, 1–4 products used and a DB.
  - Projects:
    - about 32 % of clients get a rollout project: setup epics, a data migration and a go-live milestone;
    - 20 internal programmes;
    - 3 support contracts with `covers` links and no epics.
  - Epics get a quarter, a status, `changes` links to components, and 1–4 workers plus QA and BA people.
- **Tasks:**
  - Support contracts get 90–150 tasks, mostly bugs.
  - Each non-milestone epic gets 4–14 tasks (Planned) or 18–44 (other statuses), × 1.6 for the core epics ep1–ep7. 4 % of tasks have no epic, so they count on the project.
  - The status mix follows the epic's status.
  - Types are Story, Task and Bug; priorities 1–4.
  - Each task gets an assignee, a tester and a reporter from realistic pools, and 1–2 components.
  - Dates are days before "today", with the reference date 2026-12-29. Sprints are "YYYY Sn", two weeks each.
  - Titles come from templates that depend on the epic, for example "port {c} packages to PL/pgSQL" and "Helm chart for {c}".
- **SQL:**
  - E-mails are `f.lastname@northstar.example`; logins are first initial + last name.
  - The source per type is hr, corpdb, confluence or jira. Inferred edges get origin `inferred` and source `gitlab`.
  - Task dates are written as `now() - interval 'N day'`, so the data is always "current" when loaded.

### 8.2 Expected volume (check it)

The generator prints these lines:

```
768 entities, 2777 links (636 parent), 1350 attribute values
3644 tasks, 12628 task links { review: 212, todo: 927, prog: 305, done: 2069, blocked: 131 } unassigned 281, no epic 591
{ dept: 34, employee: 306, project: 43, epic: 174, product: 18, component: 87, domain: 34, env: 19, client: 53 }
```

Finer breakdown:

- **Departments:** 1 company, 7 departments, 26 teams.
- **Components:** 77 components and 10 modules.
- **Domains:** 13 areas and 21 sections.
- **Epics:** 148 epics and 26 milestones.
- **Lateral links by type:** works 592, supports 384, runs 359, knows 336, changes 151, uses 131, area 87, needs 67, client 17, covers 11, target 6; 139 of them inferred.
- **Tasks:**
  - by type: Story 1597, Task 1138, Bug 909;
  - by priority (1–4): 337, 938, 1839, 530;
  - spread over 189 containers, with up to 134 tasks each;
  - Jira statuses: Done 1592, To Do 454, Closed 373, Backlog 287, In Progress 239, Selected for development 186, Won't Do 104, Blocked 98, Code Review 81, In Testing 81, In Development 66, Ready for QA 50, Waiting for customer 33.

`sample-data.sql` is 4929 lines long. The output must be byte-identical to the reference.

---

## 9. Run and develop

```bash
docker compose up -d --build          # app http://localhost:8090 · API http://localhost:8091/api/meta
docker compose down -v                # also drops the DB (the sample loads only into an empty DB)
docker compose up -d db backend && cd frontend && npm install && npx ng serve   # dev on :4200, /api → :8091
cd backend && docker run --rm -v $PWD:/src -v plexus-m2:/root/.m2 -w /src maven:3.9-eclipse-temurin-21 mvn -q -B test
```

---

## 10. Unit tests (backend, JUnit 5, no Spring context)

`GraphTest`:

- `dumpCarriesAttributesOfKnownEntitiesOnly`
- `plexPlacesParentsChildrenLinksAndSiblings`
- `routeFindsShortestPathsAndCountsThem`
- `routeSkipsRootsAndReportsNoConnection`
- `componentWithOneSupporterIsFlagged`
- `resolveMatchesNamesIgnoringPunctuation`

`TaskIndexTest`, on a small hand-made graph and task list with a fixed `asOf`:

- `naturalOrderComparesNumbersByValue`
- `windowKeepsOpenTasksAndThoseClosedRecently`
- `rollupCountsTasksOntoPairsByStatus`
- `scopeFollowsTheEntityType`
- `pagesAreMostUrgentFirstAndCountBeforeTheCategoryFilter`
- `summaryGivesRolesForPeople`
- `planeGroupsAndCapsBoxes`

---

## 11. Debugging and verification harness (browser)

`backup_prompt/e2e/` holds Playwright walkthroughs:

- `app.e2e.mjs` runs against the Docker app on :8090.
- `mockup.e2e.mjs` runs against `mockup/index.html`.

Each script:

1. clears localStorage;
2. walks every view and feature;
3. takes screenshots;
4. checks the reference numbers (section 12);
5. **fails if the page logged any error**.

Run them in the Playwright Docker image with `--network host` (see `e2e/README.md`). Look at the
screenshots yourself after each milestone; a passing script is not proof that the layout reads well.

`e2e/record.mjs` and `e2e/make-media.sh` re-create the visual reference in `examples/` from a running build:

- the same 21 stills;
- the same 10 scripted clips, with a visible cursor, converted to GIF and MP4.

Use them to compare your build with the reference, frame by frame.

---

## 12. Acceptance: reference values for the sample data

The dates are relative to the moment the data was loaded, so these values hold on any day.

| Check | Expected |
|---|---|
| `GET /api/tasks/rollup?window=0 / 30 / 90 / -1` → total | **1575 / 1856 / 2442 / 3644** (rows 2319 / 2592 / 3139 / 3846) |
| `GET /api/tasks/summary?entity=e2&role=a&window=30` | total 14, v [4,4,4,0,2]; roles a=14, t=0, r=7; epics ep1 12 (10 open), ep7 2 (2 open) |
| Plane window 30, `status` | 5 columns: To do 927 · In progress 305 · Review / test 212 · Blocked 131 · Done 281; the To do › Backlog box shows "+N more" with **287** tasks in the list |
| Plane `epic` | 43 top boxes; the biggest is Order Hub v2 at 98 |
| Plane `people` | Development 1397 · Customer support 125 · Analytics 50 · Product design 3 · Unassigned 281 |
| Plane `comp` | 18 top boxes; Payment Gateway 241 is the biggest |
| Plane `tech` | 7 boxes: Java 837 · TypeScript 452 · Go 349 · C# 251 · PL/SQL 217 … |
| Plane `sprint` | 2027 S1 168 · 2026 S26 795 · 2026 S25 249 · 2026 S24 38 · No sprint (backlog) 606 |
| Plane `age` | Updated this week 500 · 1–4 weeks 700 · Stale 1–3 months 240 · over 3 months 135 · Closed 281 |
| Plane search `q=blocked` (window 30) | 131 matches |
| Matrix with PostgreSQL port 2027 selected (assignee, window 30) | 26 cells (the same in the mockup and the app) |
| Focus on Ivan Petrov → Jira card, assignee row → task list | 14 rows; the status chips filter them; Esc closes the list |
| `GET /api/nodes/ctar` → insight | "6 people support this. Runs on Oracle 19c and PostgreSQL 15 and Java 21 and VMware VMs." |
| `GET /api/nodes/ctar/around?depth=2` → hint | "Tariff Engine: 16 direct links, 36 more at two steps (7 busy hubs not expanded). …" |
| `GET /api/route?from=e2&to=knw` → hint | "Ivan Petrov → Northwind Telecom: 3 steps, 3 routes (organisation and platform roots skipped). …" |
| Window "all" in the UI | the task plane reports 3644 tasks |
| Speed | a Focus re-centre on click ≤ ~50 ms (prefetched); `/api/tasks/plane` ≤ 0.35 s |
| Console | no errors in either walkthrough |

---

## 13. Build order (milestones)

1. **Mockup, Focus only.** Core data, the Cards look, the plex layout, the tween, peek, the details panel, search, history and the legend.
2. **Map and 3D** in the mockup, including route mode and the layer list. Switching views leaves no residue.
3. **The generator** (`tools/sample`), which fills the mockup. Check the volumes in section 8.2.
4. **Backend:**
   - schema V1 and V2, the Graph snapshot and the graph API;
   - the sample loader, the connectors and the sync;
   - GraphTest.
5. **Angular app:** port the mockup view by view: store, api, search, browse, focus, map, layers, details and legend. Run it in Docker with nginx.
6. **Layer planes with groupings**, in the mockup first, then in `groupings.ts` and the layers view.
7. **Jira tasks:**
   - V3, `TaskIndex`, `TaskService`, the task API, the Jira task connector, `sample-tasks.sql` and `TaskIndexTest`;
   - then the client: TaskStore, the header filters, the Focus pills and groups, the 3D pies, the task plane, the Jira card, the task list and the Matrix;
   - mockup first, then the app.
8. **README and verification:** the README (section 2), both e2e walkthroughs, the screenshots, and the acceptance table.
   Record your build with `e2e/record.mjs` and compare it with `examples/` (section 1.1).

## 14. Pitfalls already met (avoid them)

- **CORS:** nginx must forward `Host $http_host`, with the port. Without it, Spring sees a cross-origin POST or PUT and returns 403, which breaks the task list (`POST /query`) and Save notes.
- **Saved state:** never persist the state before it has been read back, or a reload loses the user's state.
- **Residue between views:** each view is destroyed when you switch, and the task list closes. A plane exit animation keeps its layout until it finishes.
- **Angular template types:** a select value is a string. Convert it to the window's numeric type (for example `$any(+$any($event.target).value)`).
- **Busy hubs** (a platform with 40 components and 28 people): Focus shows what fits, with an "x of y" label. The 3D view and the catalogue load the whole graph, which is fine up to a few thousand entities.
- **Playwright:** "To do" appears in several places, so use `.first()` or a scoped locator.
- **Natural sort** applies everywhere keys or sprints are ordered (PGP-9 before PGP-10).

## 15. Not in scope (say so in the README)

- **Sign-in:** none. Put the app behind SSO before real data goes in, and respect Jira and Confluence permissions.
- **Task index scale:** it lives in memory, which is fine up to a few hundred thousand tasks. Beyond that, move the rollups into SQL.
- **Real instances:** the connectors were written against the public APIs and not run against real instances. Expect mapping fixes on the first real sync.
- **Attributes:** no connector fills `node_attr` yet. HR or the corporate DB would feed roles and skills.
