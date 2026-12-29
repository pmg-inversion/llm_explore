package com.plexus.sync;

import com.plexus.config.PlexusProperties;
import com.plexus.graph.Graph;
import com.plexus.model.Node;
import com.plexus.tasks.TaskRepository;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.plexus.sync.Http.*;

/**
 * Fills the task cache from Jira Cloud (REST v3): every issue of the configured projects except epics.
 * Incremental: asks only for issues updated since the last sync (less a day, since Jira's JQL dates have
 * minute precision in the API user's time zone); every fullEveryDays it reads everything and drops cached
 * tasks that Jira no longer returns. People are matched to employees by e-mail, components by name;
 * the project and epic must already be entities (run the "jira" connector first).
 */
@Component
public class JiraTaskConnector implements TaskSource {
    static final String SOURCE = "jira-tasks";
    private static final DateTimeFormatter JIRA_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSSZ");
    private static final DateTimeFormatter JQL_TIME = DateTimeFormatter.ofPattern("yyyy/MM/dd HH:mm");
    private static final Pattern SERVER_SPRINT = Pattern.compile("name=([^,\\]]+)");

    private final PlexusProperties.Jira cfg;
    private final TaskRepository repo;

    public JiraTaskConnector(PlexusProperties props, TaskRepository repo) {
        this.cfg = props.connectors().jira();
        this.repo = repo;
    }

    private PlexusProperties.JiraTasks tc() { return cfg.tasks(); }

    @Override public String source() { return SOURCE; }

    @Override public boolean enabled() {
        return cfg != null && cfg.tasks() != null && cfg.tasks().enabled() && !blank(cfg.baseUrl())
                && cfg.projectKeys() != null && !cfg.projectKeys().isEmpty();
    }

    @Override
    public Result sync(Graph g) {
        RestClient http = client(cfg.baseUrl());
        String auth = basic(cfg.user(), cfg.token());
        Instant now = Instant.now();
        Optional<Instant> hw = repo.highWater(SOURCE);
        boolean full = hw.isEmpty() || repo.lastFull(SOURCE).map(f -> f.isBefore(now.minus(Duration.ofDays(Math.max(1, tc().fullEveryDays()))))).orElse(true);

        String jql = "project in (" + String.join(",", cfg.projectKeys().stream().map(k -> "\"" + k + "\"").toList()) + ") AND issuetype != Epic";
        if (!blank(tc().jql())) jql += " AND (" + tc().jql() + ")";
        if (!full) jql += " AND updated >= \"" + JQL_TIME.format(hw.get().minus(Duration.ofDays(1)).atZone(ZoneId.systemDefault())) + "\"";
        jql += " ORDER BY updated ASC";

        List<String> fields = new ArrayList<>(List.of("summary", "issuetype", "status", "priority", "assignee", "reporter",
                "components", "created", "updated", "resolutiondate", "project"));
        for (String f : new String[]{tc().epicField(), tc().testerField(), tc().sprintField()}) if (!blank(f)) fields.add(f);

        Set<String> seen = new HashSet<>();
        Instant top = hw.orElse(Instant.EPOCH);
        int links = 0;
        String next = null;
        do {
            Map<String, Object> body = new HashMap<>();
            body.put("jql", jql);
            body.put("fields", fields);
            body.put("maxResults", 100);
            if (next != null) body.put("nextPageToken", next);
            Map<String, Object> r = map(http.post().uri("/rest/api/3/search/jql").header("Authorization", auth)
                    .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(Map.class));
            List<TaskRepository.Row> rows = new ArrayList<>();
            for (Object o : list(r.get("issues"))) {
                TaskRepository.Row row = row(g, map(o));
                if (row == null) continue;
                rows.add(row);
                seen.add(row.key());
                links += (row.assignee() != null ? 1 : 0) + (row.tester() != null ? 1 : 0) + (row.reporter() != null ? 1 : 0) + row.components().size();
                if (row.updated() != null && row.updated().isAfter(top)) top = row.updated();
            }
            repo.upsert(rows);
            next = Boolean.TRUE.equals(r.get("isLast")) ? null : str(r.get("nextPageToken"));
        } while (next != null);

        int removed = 0;
        if (full) {
            List<String> pids = cfg.projectKeys().stream().map(k -> project(g, k)).filter(Objects::nonNull).toList();
            removed = repo.deleteMissing(pids, seen);
        }
        repo.setHighWater(SOURCE, top, full);
        return new Result(seen.size(), links, removed, (full ? "full" : "incremental") + " sync: " + seen.size() + " tasks"
                + (full ? ", " + removed + " removed" : ""));
    }

    TaskRepository.Row row(Graph g, Map<String, Object> issue) {
        Map<String, Object> f = map(issue.get("fields"));
        String key = str(issue.get("key"));
        if (key == null) return null;
        Map<String, Object> status = map(f.get("status"));
        String cat = str(map(status.get("statusCategory")).get("key"));
        String epic = null;
        if (!blank(tc().epicField())) {
            Object e = f.get(tc().epicField());
            String ek = e instanceof Map<?, ?> m
                    ? ("Epic".equalsIgnoreCase(str(map(map(map(e).get("fields")).get("issuetype")).get("name"))) ? str(m.get("key")) : null)
                    : str(e);
            epic = entity(g, "epic", ek);
        }
        List<String> comps = new ArrayList<>();
        for (Object c : list(f.get("components"))) g.resolve("component", str(map(c).get("name"))).ifPresent(n -> comps.add(n.id()));
        return new TaskRepository.Row(key, project(g, str(map(f.get("project")).get("key"))), epic,
                Objects.requireNonNullElse(str(f.get("summary")), key), Objects.requireNonNullElse(str(map(f.get("issuetype")).get("name")), "Task"),
                Objects.requireNonNullElse(str(status.get("name")), "Open"), "done".equals(cat) || "new".equals(cat) ? cat : "indeterminate",
                str(map(f.get("priority")).get("name")), blank(tc().sprintField()) ? null : sprint(f.get(tc().sprintField())),
                time(f.get("created")), time(f.get("updated")), time(f.get("resolutiondate")),
                person(g, f.get("assignee")), blank(tc().testerField()) ? null : person(g, f.get(tc().testerField())),
                person(g, f.get("reporter")), comps);
    }

    static String project(Graph g, String key) { return entity(g, "project", key); }

    /** The "jira" connector names entities jira:KEY; other sources keep the key as the external id. */
    static String entity(Graph g, String type, String key) {
        if (blank(key)) return null;
        if (g.has("jira:" + key)) return "jira:" + key;
        return g.byExternal(type, key).map(Node::id).orElse(null);
    }

    /** A user picker, or a multi-user picker (the first person counts). */
    static String person(Graph g, Object u) {
        if (u instanceof List<?> l) u = l.isEmpty() ? null : l.get(0);
        return g.byEmail(str(map(u).get("emailAddress"))).map(Node::id).orElse(null);
    }

    /** Cloud gives sprint objects, Server strings like "...[id=1,name=Sprint 7,state=ACTIVE...]"; the active one wins, else the latest. */
    static String sprint(Object v) {
        List<Object> l = v instanceof List<?> x ? new ArrayList<>(x) : v == null ? List.of() : List.of(v);
        String name = null;
        for (Object o : l) {
            String n, state;
            if (o instanceof Map<?, ?>) { n = str(map(o).get("name")); state = str(map(o).get("state")); }
            else { Matcher m = SERVER_SPRINT.matcher(str(o)); n = m.find() ? m.group(1) : null; state = str(o).contains("state=ACTIVE") ? "active" : ""; }
            if (n == null) continue;
            name = n;
            if ("active".equalsIgnoreCase(state)) return n;
        }
        return name;
    }

    static Instant time(Object v) {
        if (v == null) return null;
        try { return OffsetDateTime.parse(str(v), JIRA_TIME).toInstant(); }
        catch (Exception e) {
            try { return OffsetDateTime.parse(str(v)).toInstant(); } catch (Exception e2) { return null; }
        }
    }
}
