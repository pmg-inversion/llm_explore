# Visual reference

These are screenshots and screen recordings of the reference build: the Angular app with the sample data, at
1440 × 880, recorded on 2026-12-30 from commit `4c68b65`. The mockup looks the same. Use them as the target
when rebuilding with `../PROMPT.md`: compare your build side by side with these, especially the motion.

- **`static/`**: PNG screenshots at 1.5× pixel density.
- **`motion/`**: each clip as a **GIF** (640 px wide, 8 fps; plays inline here) and an **MP4** (full 1440 × 880; open it for detail and real timing).
- **Cursor:** the grey dot in the clips is the mouse; it shrinks on a click.
- **Re-recording:** see `../e2e/README.md`.

The timings to match are written under each clip. The GIFs drop frames, so judge speed from the MP4.

---

## In motion

### Focus: re-centring and history
![Focus navigation](motion/focus-navigate.gif)

[MP4](motion/focus-navigate.mp4). The clip goes Tariff Engine → hover Billing Suite → click Ivan Petrov → his epic → its project → Back → Back.

- Clicking a card makes it glide to the centre and grow into the focus card. Cards that stay glide to their new places, new cards grow out of the old centre, and leaving cards fade out. All of this is one tween, **360 ms, ease-out cubic**.
- The lines follow the cards in every frame; they never jump at the end.
- Hovering a card highlights its links in the accent blue.
- The breadcrumb trail grows with each step, and **← Back** retraces it with the same animation.

### Focus: peek
![Focus peek](motion/focus-peek.gif)

[MP4](motion/focus-peek.mp4)

- Rest the mouse on a card for **260 ms** and its other links fan out around it as small cards with dashed lines, labelled with the relation ("works on", "part of"). The rest of the view fades to 30 %.
- Moving to another card swaps the peek. Moving away closes it.
- Clicking a card focuses it. You must not accidentally click a peek card on the way.

### Focus: tasks on links and the role filter
![Focus tasks](motion/focus-tasks.gif)

[MP4](motion/focus-tasks.mp4). The epic Port Tariff Engine to PG, with the role switched between assignee, tester and reporter.

- People tied to the epic only through tasks form their own group (*Task assignees* for the assignee role). The group follows the role chosen in the header.
- The count pills (red when some tasks are blocked) and the line thickness change.
- Entity links never change.

### Map: tracing, and a route between two entities
![Map trace](motion/map-trace.gif)

[MP4](motion/map-trace.mp4)

- Hovering a card lights the route(s) back to the focus in blue, dims everything else to about 20 %, and writes one route into the hint line.
- Typing a target in "How is it connected to…" switches to route columns: Start → Step 1 → Step 2 → Target.
- In route mode, each line carries its relation label.

### 3D layers: the stack
![3D stack](motion/3d-stack.gif)

[MP4](motion/3d-stack.mp4)

- The stack rotates slowly on its own until you touch it.
- Dragging rotates it, and the wheel zooms.
- Hovering a layer in the list highlights its plane and flies out its entities.
- The Jira tasks layer is a field of **ring-pies**, one per epic, sliced by status.
- Selecting Ivan Petrov draws his links and his task lines to the pies of his epics.

### 3D layers: a layer plane and its groupings
![Layer plane](motion/layer-plane.gif)

[MP4](motion/layer-plane.mp4)

- Clicking a layer's name flies its plane from the stack to the front and flattens it, over **650 ms**. The entities fly from their dots into boxes.
- Changing the grouping (Role / skill → Project → Org structure) re-packs the boxes.
- People in two groups appear twice (×2), and hovering one copy ties the copies together.
- **← All layers** flies the plane back into the stack.

### The task plane
![Task plane](motion/task-plane.gif)

[MP4](motion/task-plane.mp4)

- On the Status board, the columns run in workflow order, and each box has a status strip on its top edge.
- Zoomed far out, each box becomes a status bar. Zoomed back in, the task dots return.
- Opening To do › Backlog zooms to that box.
- **+N more** opens the task list with all 287 tasks of the box. A row expands into the task's details, and Esc closes the list but keeps the plane.
- Switching to People regroups the tasks by department → team → person.

### Matrix
![Matrix](motion/matrix.gif)

[MP4](motion/matrix.mp4)

- With PostgreSQL port 2027 selected, the rows are people and the columns are its epics.
- Hovering a cell highlights its row and column and writes its counts into the hint.
- Clicking a cell opens its tasks.
- Selecting Ivan Petrov switches the matrix to him and his team.

### Jira card → task list
![Task list](motion/task-list.gif)

[MP4](motion/task-list.mp4)

- The panel's Jira card has one row per role, each with a status bar.
- A row opens the task list. The status chips filter it, a row expands into its details, and ✕ closes it.

### Switching views leaves nothing behind
![View switching](motion/view-switch.gif)

[MP4](motion/view-switch.mp4)

- Focus → Map → 3D → Matrix → Focus.
- Each view appears clean, with no cards, lines or canvas left over from the previous one.

---

## Stills

| | |
|---|---|
| ![](static/01-focus-component.png) **01 Focus: a component.** Parents above, children below, link groups on the left with "Label · N", siblings on the right on dotted lines. +N badges and task pills sit on the cards. The panel shows the insight, the source and the Jira card. | ![](static/02-focus-peek.png) **02 Peek.** A hovered card fans out its other links; the rest fades. |
| ![](static/03-focus-person-tasks.png) **03 Focus: a person.** Task pills (12, 2) on the epics, and thicker lines where there are more tasks. The Jira card reads 14 / 0 / 7 by role. | ![](static/04-focus-epic-task-group.png) **04 Focus: an epic.** The group *Task assignees*: people tied to the epic only through tasks. |
| ![](static/05-focus-busy-hub.png) **05 A busy hub** (Oracle 19c). Only what fits is shown, with "x of y" labels; the panel lists everything. | ![](static/06-map-two-steps.png) **06 Map, two steps.** Columns by layer with counts; the second step is lighter. |
| ![](static/07-map-hover-trace.png) **07 Map: hover traces.** The route from the hovered card back to the focus, in blue; the rest dims. | ![](static/08-map-route.png) **08 Map: a route.** Start → steps → Target, with relation labels on the lines. |
| ![](static/09-3d-stack.png) **09 3D stack.** Seven planes, the layer list, and pies on the Jira tasks layer. | ![](static/10-plane-people-by-role.png) **10 Layer plane: People by Role / skill.** Boxes with counts; the selected entity's links are ringed. |
| ![](static/11-plane-product-structure.png) **11 Layer plane: Product structure.** Boxes nested product → component → module. | ![](static/12-task-plane-epic.png) **12 Task plane: Project → epic.** Status strips on the boxes, "+N more" slots. |
| ![](static/13-task-plane-status-board.png) **13 Task plane: Status board.** Five columns in order, each split by Jira status, 12 tasks per box. | ![](static/14-task-plane-zoomed-out.png) **14 Task plane zoomed out.** Each box becomes a status bar. |
| ![](static/15-task-plane-people-zoomed-in.png) **15 Task plane: People, zoomed in** on Development › CRM team. There is one box per person, each with its tasks as status-coloured dots and a status strip on top. The side list opens down to single tasks, with key, title and status. | ![](static/16-matrix-project.png) **16 Matrix.** People × epics of a project. Darker means more tasks; a red dot means some are blocked. |
| ![](static/17-task-list-details.png) **17 Task list.** Status chips, rows most urgent first, an expanded task with Epic, Project, people, components, sprint and dates. | ![](static/18-browse-catalogue.png) **18 Browse all.** The catalogue in columns by layer, with a filter. |
| ![](static/19-dark-focus.png) **19 Dark theme, Focus.** The same tokens through `light-dark()`. | ![](static/20-dark-task-plane.png) **20 Dark theme, task plane.** |
| ![](static/21-phone-focus.png) **21 Phone, 390 px.** The header wraps and the panel goes below. **This is a known weak spot:** cards overlap in the small Focus stage. Improve on it rather than copying it. | |
