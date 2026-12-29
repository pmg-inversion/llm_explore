package com.plexus.sync;

import com.plexus.graph.Graph;

/**
 * A source of tasks for the task cache. Unlike a Connector it does not feed the graph: it writes tasks and their
 * links to entities (resolved through the current graph) and returns how many tasks it stored.
 */
public interface TaskSource {

    String source();

    boolean enabled();

    Result sync(Graph current) throws Exception;

    /** stored: tasks written; links: their links to entities; removed: tasks deleted in a full pass. */
    record Result(int stored, int links, int removed, String message) {}
}
