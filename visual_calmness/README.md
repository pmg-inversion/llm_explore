# Plexus

A graph of what the company builds and who knows what: products, components, subject areas, people, departments, projects, epics, clients and platforms, and the links between them, plus the Jira tasks behind those links. It has four views:

- **Focus**: TheBrain-style. Parents sit above the selected entity, children below, related entities on the left and siblings on the right. Hover a card, or tap its +N badge, to peek at its other links.
- **Map**: entities in columns by layer, with routes traced on hover. It can also answer "how is A connected to B?" as the shortest routes between two entities.
- **3D layers**: one plane per kind of entity. A list beside it names every entity of a layer and can be searched. Click a layer's name (on the canvas or in the list) to bring that layer forward as a flat **plane**, where its entities sit in boxes by the grouping you pick (see below). Esc or *← All layers* goes back to the stack.
- **Matrix**: people × epics. Each cell counts the tasks one person has in one epic, in the chosen role, and a red dot marks blocked tasks. It follows the selection: a person shows their team, a project its epics, a component the epics with tasks on it.

### Jira tasks

There are far too many tasks to draw one by one, so tasks are not entities. They are counted onto the links between entities they touch: person and epic in each role, epic and component, product and epic. They show up as:

- **Focus**: a count pill on each card tied to the centre by tasks (red if some are blocked), and a thicker line for more tasks. Partners linked only through tasks form a group such as *Task assignees · 13*.
- **3D layers**: a *Jira tasks* layer with one ring per epic (or per project, for tasks with no epic), sized by its tasks and sliced by status. Hovering a person draws lines to their epics' rings.
- **The task plane**: open the Jira tasks layer to see the tasks one by one, grouped by project → epic, status (a board), people (staff structure, in the chosen role), component, technology, sprint or age. Each box shows its 40 most urgent tasks (12 on the board) and lists the rest under *+N more*. Zoomed out, each box becomes a status bar.
- **Details panel**: a Jira card with the entity's tasks by role and status, and its busiest people and epics. Any row opens a task list with status filters and task details.

Two filters in the header apply everywhere: the **role** whose links are counted (assignee, tester or reporter) and the **window** (open only, open plus those closed in the last 30 or 90 days, or all). Statuses map to five categories (to do, in progress, review / test, blocked, done) through the `task_status` table. A status not listed there falls back to Jira's own status category.

### Groupings in a layer plane

| Layer | Group by |
|---|---|
| Organisation | Structure (nested departments and teams) · Products supported by its people |
| People | Org structure (nested: department → team) · Role / skill · Project · Subject expertise (nested: area → section) · Platform skills (nested: group → platform) · Location |
| Projects and epics | Project structure · Status · Client · Product affected · Quarter |
| Products and components | Product structure (nested: product → component → module) · Platform · Subject area · Tech stack · Clients |
| Jira tasks | Project → epic · Status (board) · People · Component · Technology · Sprint · Age (these are grouped by the server, see `TaskIndex.plane`) |
| Subject areas and platforms | Hierarchy · Kind · Used by product |
| Clients | Industry · Region · Product used · Platform |

An entity can belong to several groups: someone who is both a developer and a DevOps engineer appears in both boxes, marked ×2, and hovering one copy ties all its copies together. The selected entity and everything linked to it are ringed, so selecting a project and grouping people by role shows who works on it in each role. The groupings are defined in `frontend/src/app/core/groupings.ts` (and the same list in the mockup).

## Layout

| Path | What it is |
|---|---|
| `mockup/index.html` | Single-file prototype with sample data and no server. The visual reference: change the look here first, then port it. |
| `backend/` | Spring Boot 4.1 (Java 21) REST API over PostgreSQL 17, with Flyway migrations and connectors for Jira, GitLab, Confluence and the corporate DB. |
| `frontend/` | Angular 22 (standalone components, signals, zoneless), served by nginx, which also proxies `/api`. |
| `docker-compose.yml` | Postgres + backend + frontend. |

## Run

```bash
docker compose up -d --build
```

- App: http://localhost:8090
- API: http://localhost:8091/api/meta (direct; the app reaches it through nginx at `/api`)
- On first start into an empty database, the backend loads the fictional sample company (`PLEXUS_SAMPLE_DATA=true`). Set it to `false` for real data.
- The sample company is big enough to show how the views cope with size: 768 entities (306 people in 34 departments and teams, 18 products with 87 components and modules, 43 projects with 174 epics, 53 clients) and 2,777 links. The sample is loaded only into an empty database, so after updating it run `docker compose down -v` first. That drops the database, notes included.

### Sample data

`tools/sample/generate.mjs` builds the sample from a hand-made core (`tools/sample/core.mjs`: the Tariff Engine, PostgreSQL port and Northwind stories) plus seeded generated data, and writes it to both `mockup/index.html` (between the `@sample-data` markers) and `backend/src/main/resources/db/sample/sample-data.sql`. It also writes about 3,600 Jira tasks to `sample-tasks.sql`, which the backend loads when the task table is empty. Change the core or the generator, never the output:

```bash
node tools/sample/generate.mjs
```

Stop with `docker compose down`, or `docker compose down -v` to also drop the database.

### Developing the frontend

```bash
docker compose up -d db backend      # API on :8091
cd frontend && npm install && npx ng serve   # http://localhost:4200, /api is proxied to :8091
```

### Backend tests

```bash
docker build -t plexus-backend:dev backend    # runs the unit tests (GraphTest) during the build
```

## How it works

- **Data model.** A typed property graph. `node` has an id, type, title, sub (role or kind), notes, source, external id, e-mail and login. `node_attr` holds multi-valued attributes used for grouping: `role` and `location` of people, `status` of projects and epics, `quarter` of epics, `stack` of components, `industry` and `region` of clients. `edge` has src, dst, type, confidence and origin. Type `parent` is the hierarchy; every other type (`supports`, `knows`, `works`, `changes`, `runs`, `area`, `uses`, `client`, `target`, `covers`, `needs`) is a lateral link. `confidence > 0` marks a link inferred from activity, which is drawn dashed.
- **Speed.** The backend keeps an immutable in-memory snapshot of the whole graph (`Graph.java`) and swaps in a new one after every change. Each query is a few map lookups, about 15 ms end to end through nginx. The frontend caches responses and prefetches an entity's Focus data when the mouse hovers its card, so a click re-centres within about 50 ms. Cards move with one `requestAnimationFrame` tween rather than per-frame Angular change detection.
- **Who wins.** Sync never overwrites people's notes. A link added by hand (`origin = manual`) is never overwritten by an imported or inferred one.

## API

| Method and path | Returns |
|---|---|
| `GET /api/meta` | Entity types, layers, link labels |
| `GET /api/graph` | Every entity, link and attribute, in compact form (3D view and planes, catalogue, peek) |
| `GET /api/search?q=` | Entities by title, role or type |
| `GET /api/nodes/{id}` | Details panel: links grouped by type, an automatic finding, source, notes |
| `GET /api/nodes/{id}/plex` | Focus view: parents, children, lateral groups, siblings (the 12 most-linked, plus the total) |
| `GET /api/nodes/{id}/around?depth=1\|2` | Map view: columns by layer and links |
| `GET /api/route?from=&to=` | Shortest routes, at most 6 steps (company and platform roots skipped) |
| `PUT /api/nodes/{id}/notes` | Save notes `{ "notes": "..." }` |
| `POST /api/links` | Add a manual link `{ "src", "dst", "type" }` |
| `GET /api/sync`, `POST /api/sync/{source}` | Connector status; run one connector now |
| `GET /api/tasks/meta` | Status categories, the status mapping, the task count, the Jira URL |
| `GET /api/tasks/rollup?window=` | Task counts on links, by status: person–container per role, component–container, product–container, per container. A container is an epic, or a project for its tasks with no epic |
| `GET /api/tasks/summary?entity=&role=&window=` | The Jira card of an entity |
| `GET /api/tasks?scope=&role=&container=&keys=&cat=&q=&window=&page=&size=` | A task list, most urgent first, with counts by status. `POST /api/tasks/query` takes the same fields as JSON, for long lists of keys |
| `GET /api/tasks/plane?grouping=&role=&window=&q=` | The task plane as a tree of boxes, each with its first tasks; matches of `q` come first |
| `GET /api/tasks/{key}`, `POST /api/tasks/reload` | One task; rebuild the in-memory task index |

## Connectors

Every connector is off until enabled. Set these variables in the shell, or in a `.env` file next to `docker-compose.yml` (it is git-ignored). `PLEXUS_SYNC_CRON` (a Spring cron, e.g. `0 0 2 * * *`) syncs every enabled connector on a schedule; `-` turns the schedule off.

| Connector | Variables | What it brings in |
|---|---|---|
| Jira Cloud | `JIRA_ENABLED`, `JIRA_URL`, `JIRA_USER`, `JIRA_TOKEN`, `JIRA_PROJECTS` (e.g. `PGP,NWR`) | Projects and their epics. An epic's Jira components become *changes* links to components of the same name; its assignee becomes a *works on* link, matched by e-mail. |
| Jira tasks | `JIRA_TASKS_ENABLED`, plus the Jira variables above. Optional: `JIRA_TASKS_JQL` (extra filter, e.g. `created >= -730d`), `JIRA_TESTER_FIELD` (a user-picker custom field), `JIRA_SPRINT_FIELD` (default `customfield_10020`), `JIRA_EPIC_FIELD` (default `parent`; or the old Epic Link field) | Every issue of the Jira projects except epics, into the task cache (`task`, `task_link`). The sync is incremental: it asks for issues updated since the last run. Every 7 days it does a full pass that also drops deleted issues. People are matched by e-mail and components by name. Run the `jira` connector first so that projects and epics exist. The in-memory index is rebuilt after each sync and every 6 hours. |
| GitLab | `GITLAB_ENABLED`, `GITLAB_URL`, `GITLAB_TOKEN`, `GITLAB_GROUP` (e.g. `products/billing`) | Repositories matched to components by name (`tariff-engine` = Tariff Engine). Authors with at least 3 merged MRs in 180 days get an inferred *supports* link; confidence grows with the MR count. People are matched by GitLab username = `login`. |
| Confluence Cloud | `CONFLUENCE_ENABLED`, `CONFLUENCE_URL`, `CONFLUENCE_USER`, `CONFLUENCE_TOKEN`, `CONFLUENCE_SPACES` | Each space becomes a subject area. A component is linked to a space when a page in it carries the component's name as a label. |
| Corporate DB | `CORPDB_ENABLED`, `CORPDB_URL`, `CORPDB_USER`, `CORPDB_PASSWORD` | Products, components (with modules), departments, employees (with e-mail and login), clients, client↔product, component↔platform. The SQL lives in `application.yml` under `plexus.connectors.corpdb.queries`; the column names are the contract, so adapt the SQL to your schema. For Oracle, add the `ojdbc11` driver to `backend/pom.xml`. |

None of the connectors fills `node_attr` yet. Roles and skills would typically come from HR or the corporate DB; `GraphRepository.replaceAttrs` is the method to call.

Run one connector now: `curl -X POST http://localhost:8091/api/sync/jira`. See the last runs: `GET /api/sync`.

## Not done yet

- The connectors are written against the public Jira, GitLab and Confluence APIs but have not been run against your instances. Expect to adjust field mappings on the first real sync.
- There is no sign-in. Put the app behind your SSO (an OIDC proxy, or Spring Security with Keycloak or AD) before it holds real data. It should also respect Jira and Confluence permissions.
- The task index lives in memory, like the graph: fine for a few hundred thousand tasks. Beyond that, move the rollups into SQL.
- The 3D view and the catalogue load the whole graph, which suits up to a few thousand entities. Beyond that they need paging or server-side filtering.
- On phones it works, but the Focus stage is small. It is built for desktop first.
- Busy entities in Focus (a platform with 40 components and 28 people) show the most-linked ones that fit, labelled "23 of 40"; the details panel lists them all.
