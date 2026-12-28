package com.plexus.model;

/** An entity of the graph: product, component, employee, department, project, epic, subject area, platform or client. */
public record Node(String id, String type, String title, String sub, String notes,
                   String source, String externalId, String email, String login) {

    public static Node of(String id, String type, String title, String sub, String source, String externalId) {
        return new Node(id, type, title, sub == null ? "" : sub, null, source, externalId, null, null);
    }
}
