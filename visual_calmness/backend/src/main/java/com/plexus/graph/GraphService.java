package com.plexus.graph;

import org.springframework.stereotype.Service;

import java.util.concurrent.atomic.AtomicReference;

/** Holds the current immutable snapshot; readers never block, writers swap in a new snapshot. */
@Service
public class GraphService {
    private final GraphRepository repo;
    private final AtomicReference<Graph> current = new AtomicReference<>();

    public GraphService(GraphRepository repo) { this.repo = repo; }

    public Graph graph() {
        Graph g = current.get();
        if (g == null) {
            reload();
            g = current.get();
        }
        return g;
    }

    public synchronized void reload() {
        current.set(new Graph(repo.loadNodes(), repo.loadEdges(), repo.loadAttrs()));
    }
}
