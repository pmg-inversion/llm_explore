package com.plexus.tasks;

import com.plexus.graph.Graph;
import com.plexus.model.Node;
import com.plexus.tasks.TaskViews.*;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Immutable in-memory snapshot of the task cache, with the queries the UI needs (keep in step with
 * mockup/index.html). Like the graph, it is rebuilt after a sync; a 100 000-task cache is a few tens of MB
 * and every query below is one pass over it. Rollups are memoised per window.
 *
 * A window chooses which tasks count: 0 = open only, n = open plus those closed in the last n days, -1 = all.
 */
public final class TaskIndex {
    public static final List<String> CATS = List.of("todo", "prog", "review", "blocked", "done");
    public static final Map<String, String> CAT_LABEL = Map.of("todo", "To do", "prog", "In progress", "review", "Review / test",
            "blocked", "Blocked", "done", "Done");
    public static final List<Integer> WINDOWS = List.of(0, 30, 90, -1);
    /** Tasks shown per box of the plane; "+N more" lists the rest. */
    public static final int CAP = 40;
    static final List<String> AGE = List.of("Updated this week", "Updated 1–4 weeks ago", "Stale: 1–3 months", "Stale: over 3 months", "Closed");
    static final Map<String, String> ROLE = Map.of("a", "assignee", "t", "tester", "r", "reporter");

    private final List<Task> tasks;
    private final Map<String, Task> byKey = new HashMap<>();
    private final Instant asOf;
    private final Map<Integer, Rollup> rollups = new ConcurrentHashMap<>();

    public TaskIndex(List<Task> tasks, Instant asOf) {
        this.tasks = List.copyOf(tasks);
        this.asOf = asOf;
        tasks.forEach(t -> byKey.put(t.key(), t));
    }

    public int size() { return tasks.size(); }

    public Optional<Task> get(String key) { return Optional.ofNullable(byKey.get(key)); }

    static int ci(String cat) { int i = CATS.indexOf(cat); return i < 0 ? 0 : i; }

    int days(Instant i) { return i == null ? 0 : (int) Math.max(0, Duration.between(i, asOf).toDays()); }

    public boolean inWindow(Task t, int win) {
        if (!t.done() || win < 0) return true;
        return win > 0 && t.resolved() != null && days(t.resolved()) <= win;
    }

    public List<Task> window(int win) { return tasks.stream().filter(t -> inWindow(t, win)).toList(); }

    public TaskView view(Task t) {
        return new TaskView(t.key(), t.title(), t.type(), t.status(), t.cat(), t.prio(), t.container(), t.project(),
                t.assignee(), t.tester(), t.reporter(), t.components(), t.sprint(),
                days(t.created()), days(t.updated()), t.resolved() == null ? null : days(t.resolved()));
    }

    /** Most urgent first: blocked, in progress, in review, to do, then done; by priority; most recently touched first. */
    public Comparator<Task> urgent() {
        return Comparator.<Task>comparingInt(t -> switch (t.cat()) { case "blocked" -> 0; case "prog" -> 1; case "review" -> 2; case "done" -> 10; default -> 3; })
                .thenComparingInt(Task::prio)
                .thenComparingInt(t -> t.done() ? days(t.resolved()) : days(t.updated()))
                .thenComparing(Task::key, TaskIndex::natural);
    }

    /** Natural order, ignoring case: PGP-9 before PGP-10, "2026 S3" before "2026 S26". */
    static int natural(String a, String b) {
        int i = 0, j = 0;
        while (i < a.length() && j < b.length()) {
            char x = a.charAt(i), y = b.charAt(j);
            if (Character.isDigit(x) && Character.isDigit(y)) {
                int si = i, sj = j;
                while (i < a.length() && Character.isDigit(a.charAt(i))) i++;
                while (j < b.length() && Character.isDigit(b.charAt(j))) j++;
                String na = a.substring(si, i).replaceFirst("^0+(?=.)", ""), nb = b.substring(sj, j).replaceFirst("^0+(?=.)", "");
                int c = na.length() != nb.length() ? na.length() - nb.length() : na.compareTo(nb);
                if (c != 0) return c;
            } else {
                int c = Character.compare(Character.toLowerCase(x), Character.toLowerCase(y));
                if (c != 0) return c;
                i++;
                j++;
            }
        }
        return (a.length() - i) - (b.length() - j);
    }

    static int[] count(Collection<Task> ts) {
        int[] v = new int[5];
        ts.forEach(t -> v[ci(t.cat())]++);
        return v;
    }

    static int open(int[] v) { return v[0] + v[1] + v[2] + v[3]; }

    // ---------- combined links ----------

    /** Tasks counted onto pairs of entities, by status: what Focus, 3D and the matrix draw. */
    public Rollup rollup(int win, Graph g) {
        return rollups.computeIfAbsent(win, w -> {
            Map<String, int[]> m = new LinkedHashMap<>();
            Map<String, String> productOf = new HashMap<>();
            int total = 0;
            for (Task t : tasks) {
                if (!inWindow(t, w) || t.container() == null) continue;
                total++;
                int c = ci(t.cat());
                String b = t.container();
                bump(m, "tot", b, b, c);
                for (String r : List.of("a", "t", "r")) if (t.person(r) != null) bump(m, r, t.person(r), b, c);
                Set<String> prods = new LinkedHashSet<>();
                for (String comp : t.components()) {
                    bump(m, "comp", comp, b, c);
                    String p = productOf.computeIfAbsent(comp, x -> upTo(g, x, "product"));
                    if (p != null) prods.add(p);
                }
                prods.forEach(p -> bump(m, "prod", p, b, c));
            }
            List<RollupRow> rows = m.entrySet().stream().map(e -> {
                String[] k = e.getKey().split("\u0001", 3);
                return new RollupRow(k[1], k[2], k[0], e.getValue());
            }).toList();
            return new Rollup(w, total, rows);
        });
    }

    private static void bump(Map<String, int[]> m, String r, String a, String b, int c) {
        m.computeIfAbsent(r + "\u0001" + a + "\u0001" + b, k -> new int[5])[c]++;
    }

    // ---------- scope: the tasks an entity is part of ----------

    /** A person (in a role), a department (its people), an epic, a project, a client (its projects), or anything with components. */
    public Predicate<Task> scope(Graph g, String id, String role) {
        Node n = g.node(id);
        return switch (n.type()) {
            case "employee" -> t -> id.equals(t.person(role));
            case "dept" -> { Set<String> ps = new HashSet<>(deep(g, id, "employee")); yield t -> ps.contains(t.person(role)); }
            case "epic" -> t -> id.equals(t.container());
            case "project" -> t -> id.equals(t.project());
            case "client" -> {
                Set<String> ps = g.lateral(id).stream().filter(l -> l.type().equals("client") && l.dir() == 0).map(Graph.Lat::id).collect(Collectors.toSet());
                yield t -> ps.contains(t.project());
            }
            default -> { Set<String> cs = new HashSet<>(compsFor(g, id)); yield t -> t.components().stream().anyMatch(cs::contains); }
        };
    }

    /** Components behind a component (with its modules), a product, a platform or a subject area. */
    static List<String> compsFor(Graph g, String id) {
        Node n = g.node(id);
        return switch (n.type()) {
            case "component" -> { List<String> l = new ArrayList<>(List.of(id)); l.addAll(deep(g, id, "component")); yield l; }
            case "product" -> deep(g, id, "component");
            case "env", "domain" -> {
                List<String> ids = new ArrayList<>(List.of(id));
                ids.addAll(deep(g, id, n.type()));
                String link = n.type().equals("env") ? "runs" : "area";
                yield ids.stream().flatMap(x -> g.lateral(x).stream()).filter(l -> l.type().equals(link) && l.dir() == 1)
                        .map(Graph.Lat::id).filter(x -> g.node(x).type().equals("component")).distinct().toList();
            }
            default -> List.of();
        };
    }

    static List<String> deep(Graph g, String id, String type) {
        List<String> out = new ArrayList<>();
        Deque<String> st = new ArrayDeque<>(g.children(id));
        Set<String> seen = new HashSet<>();
        while (!st.isEmpty()) {
            String c = st.pop();
            if (!seen.add(c)) continue;
            if (g.node(c).type().equals(type)) out.add(c);
            st.addAll(g.children(c));
        }
        return out;
    }

    static String upTo(Graph g, String id, String type) {
        String cur = id;
        Set<String> guard = new HashSet<>();
        while (cur != null && g.has(cur) && guard.add(cur)) {
            if (g.node(cur).type().equals(type)) return cur;
            List<String> ps = g.parents(cur);
            cur = ps.isEmpty() ? null : ps.get(0);
        }
        return null;
    }

    static List<String> pathTo(Graph g, String id, boolean dropRoot) {
        LinkedList<String> c = new LinkedList<>(List.of(id));
        Set<String> guard = new HashSet<>(c);
        String x = id;
        while (!g.parents(x).isEmpty() && guard.add(g.parents(x).get(0))) { x = g.parents(x).get(0); c.addFirst(x); }
        return dropRoot && c.size() > 1 ? c.subList(1, c.size()) : c;
    }

    // ---------- the panel's Jira card ----------

    public Summary summary(Graph g, String id, String role, int win) {
        Node n = g.node(id);
        List<Task> in = window(win);
        boolean byRole = n.type().equals("employee") || n.type().equals("dept");
        List<RoleCount> roles = new ArrayList<>();
        if (byRole) for (String r : List.of("a", "t", "r")) {
            List<Task> ks = in.stream().filter(scope(g, id, r)).toList();
            roles.add(new RoleCount(r, ks.size(), count(ks)));
        }
        List<Task> ks = in.stream().filter(scope(g, id, role)).toList();
        boolean epicsOnly = n.type().equals("employee");
        List<Count> people = epicsOnly ? List.of() : top(ks, t -> t.person(role), 6);
        List<Count> epics = n.type().equals("dept") || n.type().equals("epic") ? List.of() : top(ks, Task::container, 5);
        return new Summary(id, ks.size(), count(ks), roles, people, epics);
    }

    private static List<Count> top(List<Task> ks, Function<Task, String> f, int n) {
        Map<String, List<Task>> m = new HashMap<>();
        ks.forEach(t -> { String x = f.apply(t); if (x != null) m.computeIfAbsent(x, k -> new ArrayList<>()).add(t); });
        return m.entrySet().stream().sorted((a, b) -> b.getValue().size() - a.getValue().size()).limit(n)
                .map(e -> new Count(e.getKey(), e.getValue().size(), (int) e.getValue().stream().filter(t -> !t.done()).count())).toList();
    }

    // ---------- task lists ----------

    /**
     * scope: an entity (see scope()); container: where tasks are counted, exactly (an epic, or a project for its tasks with no epic);
     * keys: exact tasks; cat: one status category; q: text. The counts v ignore cat, so the list can offer them as filters.
     */
    public TaskPage page(Graph g, String scope, String role, String container, List<String> keys, String cat, String q, int win, int page, int size) {
        Predicate<Task> p = t -> inWindow(t, win);
        if (keys != null && !keys.isEmpty()) { Set<String> ks = new HashSet<>(keys); p = p.and(t -> ks.contains(t.key())); }
        if (scope != null && !scope.isBlank()) p = p.and(scope(g, scope, role));
        if (container != null && !container.isBlank()) p = p.and(t -> container.equals(t.container()));
        if (q != null && !q.isBlank()) { String s = q.trim().toLowerCase(Locale.ROOT); p = p.and(t -> text(g, t).contains(s)); }
        List<Task> all = tasks.stream().filter(p).sorted(urgent()).toList();
        int[] v = count(all);
        List<Task> shown = cat == null || cat.isBlank() ? all : all.stream().filter(t -> t.cat().equals(cat)).toList();
        int from = Math.min(shown.size(), page * size);
        return new TaskPage(shown.size(), v, page, size, shown.subList(from, Math.min(shown.size(), from + size)).stream().map(this::view).toList());
    }

    private final Map<String, String> texts = new ConcurrentHashMap<>();

    String text(Graph g, Task t) {
        return texts.computeIfAbsent(t.key(), k -> {
            StringBuilder b = new StringBuilder(String.join(" ", t.key(), t.title(), t.status(), CAT_LABEL.get(t.cat()), t.type(), Objects.toString(t.sprint(), "")));
            Stream.of(t.assignee(), t.tester(), t.reporter()).filter(Objects::nonNull).filter(g::has).forEach(x -> b.append(' ').append(g.node(x).title()));
            t.components().stream().filter(g::has).forEach(x -> b.append(' ').append(g.node(x).title()));
            return b.toString().toLowerCase(Locale.ROOT);
        });
    }

    // ---------- the task plane ----------

    /** id, label, board (columns in order), cap per box, group order (labels, "desc" or null), "none" label. */
    record Def(String id, String label, boolean board, int cap, Object order, Function<String, String> none, Function<Task, List<List<String>>> paths) {}

    public static List<Grouping> groupings() {
        return List.of(new Grouping("epic", "Project → epic"), new Grouping("status", "Status"), new Grouping("people", "People"),
                new Grouping("comp", "Component"), new Grouping("tech", "Technology"), new Grouping("sprint", "Sprint"), new Grouping("age", "Age"));
    }

    private Def def(Graph g, String id, String role) {
        Function<String, String> none = r -> "Other";
        return switch (id) {
            case "epic" -> new Def(id, "Project → epic", false, CAP, null, none,
                    t -> t.project() == null ? List.of() : List.of(t.epic() == null ? List.of(t.project(), "=No epic") : List.of(t.project(), t.epic())));
            case "status" -> new Def(id, "Status", true, 12, CATS.stream().map(CAT_LABEL::get).toList(), none,
                    t -> List.of(List.of("=" + CAT_LABEL.get(t.cat()), "=" + t.status())));
            case "people" -> new Def(id, "People", false, CAP, null, r -> switch (r) { case "t" -> "No tester"; case "r" -> "No reporter"; default -> "Unassigned"; },
                    t -> {
                        String p = t.person(role);
                        if (p == null || !g.has(p)) return List.of();
                        List<String> path = new ArrayList<>(g.parents(p).isEmpty() ? List.of() : pathTo(g, g.parents(p).get(0), true));
                        path.add(p);
                        return List.of(path);
                    });
            case "comp" -> new Def(id, "Component", false, CAP, null, r -> "No component",
                    t -> t.components().stream().filter(g::has).map(c -> pathTo(g, c, false)).toList());
            case "tech" -> new Def(id, "Technology", false, CAP, null, r -> "Not recorded",
                    t -> t.components().stream().filter(g::has).flatMap(c -> stackOf(g, c).stream()).distinct().map(v -> List.of("=" + v)).toList());
            case "sprint" -> new Def(id, "Sprint", false, CAP, "desc", r -> "No sprint (backlog)",
                    t -> t.sprint() == null || t.sprint().isBlank() ? List.of() : List.of(List.of("=" + t.sprint())));
            case "age" -> new Def(id, "Age", false, CAP, AGE, none, t -> List.of(List.of("=" + ageOf(t))));
            default -> throw new IllegalArgumentException("Unknown grouping " + id + "; one of " + groupings().stream().map(Grouping::id).toList());
        };
    }

    private String ageOf(Task t) {
        if (t.done()) return AGE.get(4);
        int d = days(t.updated());
        return AGE.get(d <= 7 ? 0 : d <= 30 ? 1 : d <= 90 ? 2 : 3);
    }

    /** A component's tech stack; modules without one inherit their parent component's. */
    static List<String> stackOf(Graph g, String c) {
        List<String> s = g.attrs(c).get("stack");
        if (s != null && !s.isEmpty()) return s;
        List<String> ps = g.parents(c);
        return !ps.isEmpty() && g.has(ps.get(0)) && g.node(ps.get(0)).type().equals("component") ? stackOf(g, ps.get(0)) : List.of();
    }

    private static final class Box {
        final String key, ent, label;
        final List<String> items = new ArrayList<>();
        final Map<String, Box> kids = new LinkedHashMap<>();
        Box(String key, String ent, String label) { this.key = key; this.ent = ent; this.label = label; }
    }

    public Plane plane(Graph g, String grouping, String role, int win, String q) {
        Def d = def(g, grouping, role);
        String noneLabel = d.none().apply(role);
        Function<String, Box> mk = key -> new Box(key, key.equals("~") || key.startsWith("=") || !g.has(key) ? null : key,
                key.equals("~") ? noneLabel : key.startsWith("=") ? key.substring(1) : g.has(key) ? g.node(key).title() : key);
        Box root = new Box("=", null, "Jira tasks");
        List<Task> in = window(win);
        for (Task t : in) {
            List<List<String>> ps = d.paths().apply(t);
            for (List<String> path : ps.isEmpty() ? List.of(List.of("~")) : ps) {
                Box x = root;
                for (String k : path) x = x.kids.computeIfAbsent(k, mk);
                x.items.add(t.key());
            }
        }
        Set<String> hits = null;
        List<String> matches = null;
        if (q != null && !q.isBlank()) {
            String s = q.trim().toLowerCase(Locale.ROOT);
            matches = in.stream().filter(t -> text(g, t).contains(s)).map(Task::key).toList();
            hits = new HashSet<>(matches);
        }
        Map<String, TaskView> shown = new HashMap<>();
        PlaneGroup r = fin(root, d, hits, shown);
        return new Plane(d.id(), d.label(), d.board(), d.cap(), in.size(), r.list().size(), r, shown, matches);
    }

    private PlaneGroup fin(Box x, Def d, Set<String> hits, Map<String, TaskView> shown) {
        List<String> full = x.items.stream().map(byKey::get).sorted(urgent()).map(Task::key).toList();
        List<String> order = hits == null ? full : Stream.concat(full.stream().filter(hits::contains), full.stream().filter(k -> !hits.contains(k))).toList();
        List<String> items = order.subList(0, Math.min(order.size(), d.cap()));
        items.forEach(k -> shown.computeIfAbsent(k, kk -> view(byKey.get(kk))));
        List<PlaneGroup> list = new ArrayList<>(x.kids.values().stream().map(b -> fin(b, d, hits, shown)).toList());
        Set<String> all = new HashSet<>(full);
        list.forEach(c -> collect(c, all));
        List<Object> ord = d.order() instanceof List<?> l ? new ArrayList<>(l) : List.of();
        Comparator<PlaneGroup> cmp = Comparator.<PlaneGroup>comparingInt(c -> c.key().equals("~") ? 1 : 0)
                .thenComparingInt(c -> { int i = ord.indexOf(c.label()); return i < 0 ? 99 : i; });
        if (d.order() == null) cmp = cmp.thenComparingInt(c -> -c.n());
        Comparator<PlaneGroup> byLabel = (a, b) -> natural(a.label(), b.label());
        cmp = cmp.thenComparing("desc".equals(d.order()) ? byLabel.reversed() : byLabel);
        list.sort(cmp);
        return new PlaneGroup(x.key, x.ent, x.label, all.size(), count(all.stream().map(byKey::get).toList()),
                count(full.stream().map(byKey::get).toList()), List.copyOf(items), full, full.size() - items.size(), list);
    }

    private static void collect(PlaneGroup g, Set<String> out) {
        out.addAll(g.full());
        g.list().forEach(c -> collect(c, out));
    }
}
