package com.plexus.sync;

import com.plexus.graph.Graph;
import com.plexus.model.Edge;
import com.plexus.model.Node;

import java.util.List;

/**
 * A source system that feeds the graph. fetch() returns entities and links in the canonical model;
 * the current graph is passed in for identity resolution (people by e-mail or login, components by name).
 */
public interface Connector {

    String source();

    boolean enabled();

    Batch fetch(Graph current) throws Exception;

    record Batch(List<Node> nodes, List<Edge> edges) {}
}
