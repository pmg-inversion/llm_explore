package com.plexus.model;

/**
 * A typed, directed link. Type "parent" is the hierarchy (src contains dst); every other type is a lateral link.
 * confidence is 0 for asserted links and 1..100 (percent) for links inferred from activity.
 */
public record Edge(String src, String dst, String type, int confidence, String origin) {

    public static Edge imported(String src, String dst, String type) {
        return new Edge(src, dst, type, 0, "imported");
    }

    public static Edge inferred(String src, String dst, String type, int confidence) {
        return new Edge(src, dst, type, confidence, "inferred");
    }
}
