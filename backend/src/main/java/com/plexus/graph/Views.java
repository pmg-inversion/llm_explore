package com.plexus.graph;

import java.util.List;
import java.util.Map;

/** Response shapes of the graph API. */
public final class Views {
    private Views() {}

    public record NodeRef(String id, String type, String title, String sub) {}

    public record Link(String s, String d, String t, int c) {}

    /** attrs: entity id -> attribute -> values, only for entities that have attributes. */
    public record GraphDump(List<NodeRef> nodes, List<Link> edges, Map<String, Map<String, List<String>>> attrs) {}

    /** Focus view: parents above, children below, lateral groups on the left, siblings on the right. */
    /** siblingTotal: how many siblings there are; at most 12 (the most-linked) are listed. */
    public record Plex(String focus, List<String> parents, List<String> children,
                       List<PlexGroup> groups, List<String> siblings, int siblingTotal) {}

    public record PlexGroup(String label, List<PlexItem> items) {}

    /** t = link type, c = confidence (0 = asserted). */
    public record PlexItem(String id, String t, int c) {}

    public record Details(NodeRef node, String typeName, String notes, String sourceText,
                          List<NodeRef> parents, List<NodeRef> children,
                          List<DetailGroup> groups, Insight insight) {}

    public record DetailGroup(String label, List<LinkedRef> items) {}

    public record LinkedRef(String id, String type, String title, String sub, int confidence) {}

    public record Insight(String text, boolean warn) {}

    public record Column(String head, List<String> ids) {}

    /** Map view, "around": entities near the focus in columns by layer. */
    public record Around(List<Column> columns, List<Link> links, Map<String, Integer> dist, String hint) {}

    /** Map view, "route": the shortest routes between two entities, in columns by step. */
    public record Route(boolean none, List<Column> columns, List<RouteLink> links,
                        int steps, long routes, String hint) {}

    /** u -> v is the direction along the route; label is the link type as read from u. */
    public record RouteLink(String s, String d, String t, int c, String u, String v, String label) {}
}
