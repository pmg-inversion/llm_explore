package com.plexus.tasks;

import com.plexus.config.PlexusProperties;
import com.plexus.graph.GraphService;
import com.plexus.tasks.TaskViews.*;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

/**
 * Jira tasks from the local cache. window: 0 = open tasks only, n = also those closed in the last n days, -1 = all.
 * role: a (assignee), t (tester) or r (reporter).
 */
@RestController
@RequestMapping("/api/tasks")
public class TaskController {
    private final TaskService tasks;
    private final GraphService graphs;
    private final TaskRepository repo;
    private final String jiraUrl;

    public TaskController(TaskService tasks, GraphService graphs, TaskRepository repo, PlexusProperties props) {
        var j = props.connectors() == null ? null : props.connectors().jira();
        this.jiraUrl = j == null || j.baseUrl() == null || j.baseUrl().isBlank() ? null : j.baseUrl().replaceAll("/+$", "");
        this.tasks = tasks;
        this.graphs = graphs;
        this.repo = repo;
    }

    private static String role(String r) {
        if (!TaskIndex.ROLE.containsKey(r)) throw new IllegalArgumentException("role must be a, t or r");
        return r;
    }

    private static int window(int w) {
        if (w < -1) throw new IllegalArgumentException("window must be -1 (all), 0 (open) or a number of days");
        return w;
    }

    private String entity(String id) {
        if (id != null && !id.isBlank() && !graphs.graph().has(id)) throw new NoSuchElementException("No entity " + id);
        return id;
    }

    @GetMapping("/meta")
    public TaskMeta meta() {
        return new TaskMeta(TaskIndex.CATS.stream().map(c -> new Category(c, TaskIndex.CAT_LABEL.get(c))).toList(),
                repo.statuses(), tasks.index().size(), TaskIndex.WINDOWS, jiraUrl);
    }

    /** Every combined link at once: a few thousand rows, small enough for the client to keep. */
    @GetMapping("/rollup")
    public Rollup rollup(@RequestParam(defaultValue = "30") int window) {
        return tasks.index().rollup(window(window), graphs.graph());
    }

    @GetMapping
    public TaskPage list(@RequestParam(required = false) String scope, @RequestParam(defaultValue = "a") String role,
                         @RequestParam(required = false) String container, @RequestParam(required = false) String keys,
                         @RequestParam(required = false) String cat, @RequestParam(required = false) String q,
                         @RequestParam(defaultValue = "30") int window,
                         @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size) {
        List<String> ks = keys == null || keys.isBlank() ? null : Arrays.stream(keys.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        return query(new TaskQuery(scope, role, container, ks, cat, q, window, page, size));
    }

    /** The same list, asked with a JSON body: for long lists of keys ("+N more" of a plane box). */
    public record TaskQuery(String scope, String role, String container, List<String> keys, String cat, String q,
                            Integer window, Integer page, Integer size) {}

    @PostMapping("/query")
    public TaskPage query(@RequestBody TaskQuery b) {
        String cat = b.cat();
        if (cat != null && !cat.isBlank() && !TaskIndex.CATS.contains(cat)) throw new IllegalArgumentException("cat must be one of " + TaskIndex.CATS);
        return tasks.index().page(graphs.graph(), entity(b.scope()), role(b.role() == null ? "a" : b.role()), entity(b.container()), b.keys(), cat, b.q(),
                window(b.window() == null ? 30 : b.window()), Math.max(0, b.page() == null ? 0 : b.page()), Math.clamp(b.size() == null ? 50 : b.size(), 1, 200));
    }

    @GetMapping("/{key}")
    public TaskView task(@PathVariable String key) {
        TaskIndex i = tasks.index();
        return i.get(key).map(i::view).orElseThrow(() -> new NoSuchElementException("No task " + key));
    }

    @GetMapping("/summary")
    public Summary summary(@RequestParam String entity, @RequestParam(defaultValue = "a") String role,
                           @RequestParam(defaultValue = "30") int window) {
        return tasks.index().summary(graphs.graph(), entity(entity), role(role), window(window));
    }

    @GetMapping("/groupings")
    public List<Grouping> groupings() { return TaskIndex.groupings(); }

    @GetMapping("/plane")
    public Plane plane(@RequestParam(defaultValue = "epic") String grouping, @RequestParam(defaultValue = "a") String role,
                       @RequestParam(defaultValue = "30") int window, @RequestParam(required = false) String q) {
        return tasks.index().plane(graphs.graph(), grouping, role(role), window(window), q);
    }

    @PostMapping("/reload")
    public Map<String, Integer> reload() {
        tasks.reload();
        return Map.of("tasks", tasks.index().size());
    }
}
