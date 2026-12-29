package com.plexus.sync;

import com.plexus.graph.Graph;
import com.plexus.graph.GraphRepository;
import com.plexus.graph.GraphService;
import com.plexus.model.Edge;
import com.plexus.model.Node;
import com.plexus.tasks.TaskService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.*;

/**
 * Runs connectors: fetch outside a transaction, upsert inside one, then swap in a fresh graph snapshot.
 * Task sources (the Jira task cache) run the same way and swap in a fresh task snapshot.
 */
@Service
public class SyncService {
    private static final Logger log = LoggerFactory.getLogger(SyncService.class);
    private final List<Connector> connectors;
    private final GraphRepository repo;
    private final GraphService graphs;
    private final TransactionTemplate tx;
    private final List<TaskSource> taskSources;
    private final TaskService tasks;

    public SyncService(List<Connector> connectors, List<TaskSource> taskSources, GraphRepository repo, GraphService graphs,
                       TaskService tasks, TransactionTemplate tx) {
        this.connectors = connectors;
        this.taskSources = taskSources;
        this.tasks = tasks;
        this.repo = repo;
        this.graphs = graphs;
        this.tx = tx;
    }

    public record Status(String source, boolean enabled, GraphRepository.RunInfo lastRun) {}

    public record Result(String source, String status, int nodes, int edges, String message) {}

    public List<Status> status() {
        Map<String, GraphRepository.RunInfo> runs = new HashMap<>();
        repo.lastRuns().forEach(r -> runs.put(r.source(), r));
        List<Status> out = new ArrayList<>(connectors.stream().map(c -> new Status(c.source(), c.enabled(), runs.get(c.source()))).toList());
        taskSources.forEach(t -> out.add(new Status(t.source(), t.enabled(), runs.get(t.source()))));
        return out;
    }

    public Result run(String source) {
        Optional<TaskSource> ts = taskSources.stream().filter(x -> x.source().equals(source)).findFirst();
        if (ts.isPresent()) return runTasks(ts.get());
        Connector c = connectors.stream().filter(x -> x.source().equals(source)).findFirst()
                .orElseThrow(() -> new NoSuchElementException("No connector " + source));
        if (!c.enabled()) throw new IllegalArgumentException("Connector " + source + " is not enabled or not configured");
        long run = repo.startRun(source);
        try {
            Graph g = graphs.graph();
            Connector.Batch b = c.fetch(g);
            Set<String> known = new HashSet<>();
            g.nodes().forEach(n -> known.add(n.id()));
            b.nodes().forEach(n -> known.add(n.id()));
            List<Edge> edges = b.edges().stream().filter(e -> known.contains(e.src()) && known.contains(e.dst())).distinct().toList();
            List<Node> nodes = b.nodes().stream().filter(n -> n.title() != null).toList();
            tx.executeWithoutResult(s -> {
                repo.upsertNodes(nodes);
                repo.upsertEdges(edges, source);
            });
            graphs.reload();
            String msg = (b.edges().size() - edges.size()) + " links skipped: an end is unknown";
            repo.finishRun(run, "ok", nodes.size(), edges.size(), msg);
            return new Result(source, "ok", nodes.size(), edges.size(), msg);
        } catch (Exception e) {
            log.warn("Sync {} failed", source, e);
            repo.finishRun(run, "failed", 0, 0, e.getMessage());
            return new Result(source, "failed", 0, 0, e.getMessage());
        }
    }

    /** nodes in the result carries tasks stored, edges their links. */
    private Result runTasks(TaskSource t) {
        if (!t.enabled()) throw new IllegalArgumentException("Task source " + t.source() + " is not enabled or not configured");
        long run = repo.startRun(t.source());
        try {
            TaskSource.Result r = t.sync(graphs.graph());
            tasks.reload();
            repo.finishRun(run, "ok", r.stored(), r.links(), r.message());
            return new Result(t.source(), "ok", r.stored(), r.links(), r.message());
        } catch (Exception e) {
            log.warn("Sync {} failed", t.source(), e);
            repo.finishRun(run, "failed", 0, 0, e.getMessage());
            return new Result(t.source(), "failed", 0, 0, e.getMessage());
        }
    }

    /** Entities first, so that tasks find their epics, people and components. */
    @Scheduled(cron = "${plexus.sync.cron:-}")
    public void runAll() {
        connectors.stream().filter(Connector::enabled).forEach(c -> run(c.source()));
        taskSources.stream().filter(TaskSource::enabled).forEach(t -> run(t.source()));
    }
}
