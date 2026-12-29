package com.plexus.model;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Entity types, layers and link labels: the vocabulary the API and the UI share. */
public final class Meta {

    public record TypeInfo(String name, int layer, String sourceText) {}

    public static final Map<String, TypeInfo> TYPES = new LinkedHashMap<>();
    public static final List<String> LAYERS = List.of(
            "Organisation", "People", "Projects and epics", "Jira tasks", "Products and components",
            "Subject areas and platforms", "Clients");
    /** The layer of Jira tasks: no entity type lives there; tasks are drawn per epic. */
    public static final int TASK_LAYER = 3;
    /** Link type -> [label seen from src, label seen from dst]. */
    public static final Map<String, List<String>> LINKS = new LinkedHashMap<>();

    static {
        TYPES.put("dept", new TypeInfo("Department", 0, "HR org structure"));
        TYPES.put("employee", new TypeInfo("Employee", 1, "HR / LDAP · Jira · GitLab"));
        TYPES.put("project", new TypeInfo("Project", 2, "Jira project"));
        TYPES.put("epic", new TypeInfo("Epic / milestone", 2, "Jira"));
        TYPES.put("product", new TypeInfo("Product", 4, "Corporate DB · products"));
        TYPES.put("component", new TypeInfo("Component", 4, "Corporate DB · Jira component · GitLab repository"));
        TYPES.put("domain", new TypeInfo("Subject area", 5, "Confluence space"));
        TYPES.put("env", new TypeInfo("Platform", 5, "Corporate DB · platforms"));
        TYPES.put("client", new TypeInfo("Client", 6, "Corporate DB · CRM"));

        LINKS.put("supports", List.of("Supports", "Supported by"));
        LINKS.put("knows", List.of("Knows", "Known by"));
        LINKS.put("works", List.of("Works on", "Team"));
        LINKS.put("changes", List.of("Changes", "Changed by"));
        LINKS.put("runs", List.of("Runs on", "Runs here"));
        LINKS.put("area", List.of("Subject area", "Components"));
        LINKS.put("uses", List.of("Uses", "Used by"));
        LINKS.put("client", List.of("Projects", "Client"));
        LINKS.put("target", List.of("Target platform", "Targeted by"));
        LINKS.put("covers", List.of("Covers", "Covered by"));
        LINKS.put("needs", List.of("Needs", "Needed for"));
    }

    private Meta() {}

    public static int layer(String type) {
        TypeInfo t = TYPES.get(type);
        return t == null ? LAYERS.size() - 1 : t.layer();
    }

    public static String typeName(String type) {
        TypeInfo t = TYPES.get(type);
        return t == null ? type : t.name();
    }

    /** Label of a lateral link as seen from one end: dir 0 = from src, 1 = from dst. */
    public static String label(String linkType, int dir) {
        List<String> l = LINKS.get(linkType);
        return l == null ? linkType : l.get(dir);
    }
}
