package com.plexus.graph;

import com.plexus.graph.Views.*;
import com.plexus.model.Edge;
import com.plexus.model.Meta;
import com.plexus.model.Node;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Immutable in-memory snapshot of the whole graph with the queries the UI needs.
 * Rebuilt from the database after every change; every query is a few map lookups,
 * so the API answers in microseconds even for tens of thousands of entities.
 */
public final class Graph {

    /** A lateral link seen from one end: dir 0 = this end is src, 1 = this end is dst. */
    public record Lat(String id, String type, int dir, int confidence) {}

    private final Map<String, Node> nodes = new LinkedHashMap<>();
    private final List<Edge> edges = new ArrayList<>();
    private final Map<String, List<String>> parents = new HashMap<>();
    private final Map<String, List<String>> children = new HashMap<>();
    private final Map<String, List<Lat>> lateral = new HashMap<>();
    private final Map<String, Set<String>> adj = new HashMap<>();
    private final Map<String, Edge> byPair = new HashMap<>();
    private final Map<String, Node> byEmail = new HashMap<>();
    private final Map<String, Node> byLogin = new HashMap<>();
    private final Map<String, Map<String, List<String>>> attrs = new LinkedHashMap<>();

    public Graph(Collection<Node> ns, Collection<Edge> es) {
        this(ns, es, Map.of());
    }

    /** attrs: entity id -> attribute -> values (roles, status, industry...), see V2__node_attributes.sql. */
    public Graph(Collection<Node> ns, Collection<Edge> es, Map<String, Map<String, List<String>>> as) {
        for (Node n : ns) {
            nodes.put(n.id(), n);
            parents.put(n.id(), new ArrayList<>());
            children.put(n.id(), new ArrayList<>());
            lateral.put(n.id(), new ArrayList<>());
            adj.put(n.id(), new LinkedHashSet<>());
            if (n.email() != null && !n.email().isBlank()) byEmail.put(n.email().toLowerCase(Locale.ROOT), n);
            if (n.login() != null && !n.login().isBlank()) byLogin.put(n.login().toLowerCase(Locale.ROOT), n);
        }
        as.forEach((id, m) -> { if (nodes.containsKey(id) && !m.isEmpty()) attrs.put(id, Map.copyOf(m)); });
        for (Edge e : es) {
            if (!nodes.containsKey(e.src()) || !nodes.containsKey(e.dst()) || e.src().equals(e.dst())) continue;
            edges.add(e);
            adj.get(e.src()).add(e.dst());
            adj.get(e.dst()).add(e.src());
            byPair.putIfAbsent(e.src() + "|" + e.dst(), e);
            byPair.putIfAbsent(e.dst() + "|" + e.src(), e);
            if ("parent".equals(e.type())) {
                children.get(e.src()).add(e.dst());
                parents.get(e.dst()).add(e.src());
            } else {
                lateral.get(e.src()).add(new Lat(e.dst(), e.type(), 0, e.confidence()));
                lateral.get(e.dst()).add(new Lat(e.src(), e.type(), 1, e.confidence()));
            }
        }
    }

    // ---------- lookups ----------

    public int size() { return nodes.size(); }

    public boolean has(String id) { return nodes.containsKey(id); }

    public Node node(String id) {
        Node n = nodes.get(id);
        if (n == null) throw new NoSuchElementException("No entity with id " + id);
        return n;
    }

    public Collection<Node> nodes() { return Collections.unmodifiableCollection(nodes.values()); }

    public Map<String, List<String>> attrs(String id) { return attrs.getOrDefault(id, Map.of()); }

    public List<String> parents(String id) { return parents.getOrDefault(id, List.of()); }

    public List<String> children(String id) { return children.getOrDefault(id, List.of()); }

    public List<Lat> lateral(String id) { return lateral.getOrDefault(id, List.of()); }

    /** An entity of a type by the id it has in its source system (a Jira project key, say). */
    public Optional<Node> byExternal(String type, String externalId) {
        if (externalId == null) return Optional.empty();
        return nodes.values().stream().filter(n -> n.type().equals(type) && externalId.equals(n.externalId())).findFirst();
    }

    public Optional<Node> byEmail(String email) {
        return email == null ? Optional.empty() : Optional.ofNullable(byEmail.get(email.toLowerCase(Locale.ROOT)));
    }

    public Optional<Node> byLogin(String login) {
        return login == null ? Optional.empty() : Optional.ofNullable(byLogin.get(login.toLowerCase(Locale.ROOT)));
    }

    /** Finds an entity of a type by name, ignoring case, spaces and punctuation ("tariff-engine" matches "Tariff Engine"). */
    public Optional<Node> resolve(String type, String name) {
        if (name == null) return Optional.empty();
        String k = norm(name);
        return nodes.values().stream().filter(n -> n.type().equals(type) && norm(n.title()).equals(k)).findFirst();
    }

    public static String norm(String s) {
        return s.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", "");
    }

    public NodeRef ref(String id) {
        Node n = node(id);
        return new NodeRef(n.id(), n.type(), n.title(), n.sub());
    }

    /** How u is linked to v, read from u: "supports", "part of", "contains"... */
    public String rel(String u, String v) {
        Edge e = byPair.get(u + "|" + v);
        if (e == null) return "";
        if ("parent".equals(e.type())) return e.src().equals(u) ? "contains" : "part of";
        return Meta.label(e.type(), e.src().equals(u) ? 0 : 1).toLowerCase(Locale.ROOT);
    }

    // ---------- whole graph ----------

    public GraphDump dump() {
        return new GraphDump(
                nodes.values().stream().map(n -> new NodeRef(n.id(), n.type(), n.title(), n.sub())).toList(),
                edges.stream().map(e -> new Link(e.src(), e.dst(), e.type(), e.confidence())).toList(),
                Collections.unmodifiableMap(attrs));
    }

    public List<NodeRef> search(String q, int limit) {
        String s = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        if (s.isEmpty()) return List.of();
        return nodes.values().stream()
                .filter(n -> (n.title() + " " + n.sub() + " " + Meta.typeName(n.type())).toLowerCase(Locale.ROOT).contains(s))
                .sorted(Comparator.<Node>comparingInt(n -> n.title().toLowerCase(Locale.ROOT).startsWith(s) ? 0 : 1)
                        .thenComparingInt(n -> Meta.layer(n.type()))
                        .thenComparing(Node::title))
                .limit(limit)
                .map(n -> new NodeRef(n.id(), n.type(), n.title(), n.sub()))
                .toList();
    }

    // ---------- focus view ----------

    public Plex plex(String id) {
        node(id);
        Set<String> seen = new HashSet<>(List.of(id));
        List<String> ps = take(parents.get(id), seen);
        List<String> cs = take(children.get(id), seen);
        Map<String, List<PlexItem>> groups = new LinkedHashMap<>();
        for (Lat l : lateral.get(id)) {
            if (!seen.add(l.id())) continue;
            groups.computeIfAbsent(Meta.label(l.type(), l.dir()), k -> new ArrayList<>()).add(new PlexItem(l.id(), l.type(), l.confidence()));
        }
        List<String> sibs = take(parents.get(id).stream().flatMap(p -> children.get(p).stream()).toList(), seen);
        int sibTotal = sibs.size();
        // a busy parent: keep the most-linked siblings
        if (sibs.size() > 12) sibs = sibs.stream().sorted(Comparator.comparingInt((String s) -> -adj.get(s).size())).limit(12).toList();
        return new Plex(id, ps, cs,
                groups.entrySet().stream().map(e -> new PlexGroup(e.getKey(), e.getValue())).toList(),
                List.copyOf(sibs), sibTotal);
    }

    private static List<String> take(List<String> ids, Set<String> seen) {
        List<String> out = new ArrayList<>();
        for (String i : ids) if (seen.add(i)) out.add(i);
        return out;
    }

    // ---------- details panel ----------

    public Details details(String id) {
        Node n = node(id);
        Map<String, List<LinkedRef>> groups = new LinkedHashMap<>();
        for (Lat l : lateral.get(id)) {
            Node o = node(l.id());
            groups.computeIfAbsent(Meta.label(l.type(), l.dir()), k -> new ArrayList<>())
                    .add(new LinkedRef(o.id(), o.type(), o.title(), o.sub(), l.confidence()));
        }
        Meta.TypeInfo t = Meta.TYPES.get(n.type());
        return new Details(ref(id), Meta.typeName(n.type()), n.notes(), t == null ? n.source() : t.sourceText(),
                parents.get(id).stream().map(this::ref).toList(),
                children.get(id).stream().map(this::ref).toList(),
                groups.entrySet().stream().map(e -> new DetailGroup(e.getKey(), e.getValue())).toList(),
                insight(n));
    }

    private Insight insight(Node n) {
        List<Lat> ls = lateral.get(n.id());
        switch (n.type()) {
            case "component" -> {
                long sup = ls.stream().filter(l -> l.type().equals("supports")).count();
                List<String> plat = ls.stream().filter(l -> l.type().equals("runs")).map(l -> node(l.id()).title()).toList();
                String text = (sup <= 1 ? "Single point of failure. " : "") + sup + (sup == 1 ? " person supports" : " people support")
                        + " this" + (plat.isEmpty() ? "" : ". Runs on " + String.join(" and ", plat)) + ".";
                return new Insight(text, sup <= 1);
            }
            case "epic" -> {
                Set<String> prods = ls.stream().filter(l -> l.type().equals("changes") && l.dir() == 0)
                        .map(l -> productOf(l.id())).filter(Objects::nonNull).collect(Collectors.toCollection(LinkedHashSet::new));
                Set<String> clients = new LinkedHashSet<>();
                prods.forEach(p -> lateral.get(p).stream().filter(l -> l.type().equals("uses")).forEach(l -> clients.add(node(l.id()).title())));
                if (clients.isEmpty()) return null;
                return new Insight("Impact: changes " + prods.size() + " product" + (prods.size() > 1 ? "s" : "")
                        + " used by " + String.join(", ", clients) + ".", false);
            }
            case "employee" -> {
                long w = ls.stream().filter(l -> l.type().equals("works")).count();
                long s = ls.stream().filter(l -> l.type().equals("supports")).count();
                boolean inf = ls.stream().anyMatch(l -> l.type().equals("knows") && l.confidence() > 0);
                return new Insight(w + " project item" + (w == 1 ? "" : "s") + " · supports " + s + " component" + (s == 1 ? "" : "s")
                        + (inf ? " · some skills inferred from GitLab" : ""), false);
            }
            case "product" -> {
                int desc = descendants(n.id(), new HashSet<>());
                long cl = ls.stream().filter(l -> l.type().equals("uses")).count();
                return new Insight(desc + " components and modules · " + cl + " clients", false);
            }
            default -> {
                return null;
            }
        }
    }

    private String productOf(String id) {
        String cur = id;
        Set<String> guard = new HashSet<>();
        while (cur != null && guard.add(cur)) {
            if (node(cur).type().equals("product")) return cur;
            List<String> ps = parents.get(cur);
            cur = ps.isEmpty() ? null : ps.get(0);
        }
        return null;
    }

    private int descendants(String id, Set<String> seen) {
        int c = 0;
        for (String ch : children.get(id)) if (seen.add(ch)) c += 1 + descendants(ch, seen);
        return c;
    }

    // ---------- map view: around ----------

    public Around around(String id, int depth, int hub) {
        Node f = node(id);
        Map<String, Integer> dist = new LinkedHashMap<>();
        List<String> ids = new ArrayList<>();
        dist.put(id, 0);
        ids.add(id);
        for (String n : adj.get(id)) { dist.put(n, 1); ids.add(n); }
        int hubs = 0;
        if (depth >= 2) {
            Map<String, List<String>> cand = new LinkedHashMap<>();
            for (String a : List.copyOf(ids.subList(1, ids.size()))) {
                if (adj.get(a).size() > hub) { hubs++; continue; }
                for (String b : adj.get(a)) if (!dist.containsKey(b)) cand.computeIfAbsent(b, k -> new ArrayList<>()).add(a);
            }
            int room = Math.max(0, 60 - ids.size());
            cand.entrySet().stream()
                    .sorted((x, y) -> Integer.compare(y.getValue().size(), x.getValue().size()))
                    .limit(room)
                    .forEach(e -> { dist.put(e.getKey(), 2); ids.add(e.getKey()); });
        }
        List<Link> links = new ArrayList<>();
        for (Edge e : edges) {
            Integer a = dist.get(e.src()), b = dist.get(e.dst());
            if (a == null || b == null || Math.abs(a - b) != 1) continue;
            if (a + b == 3 && adj.get(a == 1 ? e.src() : e.dst()).size() > hub) continue;
            links.add(new Link(e.src(), e.dst(), e.type(), e.confidence()));
        }
        TreeMap<Integer, List<String>> lanes = new TreeMap<>();
        for (String i : ids) lanes.computeIfAbsent(Meta.layer(node(i).type()), k -> new ArrayList<>()).add(i);
        List<Column> cols = lanes.entrySet().stream()
                .map(e -> new Column(Meta.LAYERS.get(e.getKey()) + " · " + e.getValue().size(), e.getValue())).toList();
        long n1 = dist.values().stream().filter(v -> v == 1).count();
        long n2 = ids.size() - n1 - 1;
        String hint = f.title() + ": " + n1 + " direct link" + (n1 == 1 ? "" : "s")
                + (depth >= 2 ? ", " + n2 + " more at two steps" : "")
                + (hubs > 0 ? " (" + hubs + " busy hub" + (hubs > 1 ? "s" : "") + " not expanded)" : "")
                + ". Hover to trace the route, click to refocus.";
        return new Around(cols, links, dist, hint);
    }

    // ---------- map view: route between two entities ----------

    public Route route(String src, String dst, Set<String> skip) {
        Node a = node(src), b = node(dst);
        Map<String, Integer> dist = new HashMap<>();
        Map<String, List<String>> pred = new HashMap<>();
        ArrayDeque<String> q = new ArrayDeque<>();
        dist.put(src, 0);
        pred.put(src, new ArrayList<>());
        q.add(src);
        while (!q.isEmpty()) {
            String u = q.poll();
            if (dist.containsKey(dst) && dist.get(u) >= dist.get(dst)) break;
            if ((!u.equals(src) && skip.contains(u)) || dist.get(u) >= 6) continue;
            for (String v : adj.get(u)) {
                if (!dist.containsKey(v)) {
                    dist.put(v, dist.get(u) + 1);
                    pred.put(v, new ArrayList<>(List.of(u)));
                    q.add(v);
                } else if (dist.get(v) == dist.get(u) + 1) {
                    pred.get(v).add(u);
                }
            }
        }
        if (!dist.containsKey(dst)) {
            return new Route(true, List.of(), List.of(), 0, 0,
                    "No connection within 6 steps between " + a.title() + " and " + b.title() + ".");
        }
        Set<String> on = new HashSet<>(List.of(dst));
        ArrayDeque<String> st = new ArrayDeque<>(List.of(dst));
        while (!st.isEmpty()) for (String u : pred.get(st.pop())) if (on.add(u)) st.push(u);
        List<String> order = on.stream().sorted(Comparator.comparingInt(dist::get)).toList();
        Map<String, Long> cnt = new HashMap<>();
        for (String v : order) cnt.put(v, v.equals(src) ? 1L : pred.get(v).stream().filter(on::contains).mapToLong(cnt::get).sum());
        int steps = dist.get(dst);
        List<List<String>> cols = new ArrayList<>();
        for (int i = 0; i <= steps; i++) cols.add(new ArrayList<>());
        order.forEach(v -> cols.get(dist.get(v)).add(v));
        List<RouteLink> links = new ArrayList<>();
        for (String v : order) for (String u : pred.get(v)) {
            if (!on.contains(u)) continue;
            Edge e = byPair.get(u + "|" + v);
            links.add(new RouteLink(e.src(), e.dst(), e.type(), e.confidence(), u, v, rel(u, v)));
        }
        List<Column> columns = new ArrayList<>();
        for (int i = 0; i <= steps; i++) columns.add(new Column(i == 0 ? "Start" : i == steps ? "Target" : "Step " + i, cols.get(i)));
        long r = cnt.get(dst);
        String hint = a.title() + " → " + b.title() + ": " + steps + " step" + (steps == 1 ? "" : "s") + ", " + r + " route" + (r == 1 ? "" : "s")
                + (skip.isEmpty() ? "" : " (organisation and platform roots skipped)") + ". Hover to trace one route.";
        return new Route(false, columns, links, steps, r, hint);
    }
}
