package com.plexus.tasks;

import java.time.Instant;
import java.util.List;

/**
 * A Jira issue as cached locally. cat is the status category the UI shows: todo, prog (in progress),
 * review (review or test), blocked, done. project and epic are entity ids; epic is null when the task has none.
 * assignee, tester and reporter are employee ids (or null); components are component ids.
 */
public record Task(String key, String title, String type, String status, String cat, String priority,
                   String project, String epic, String assignee, String tester, String reporter,
                   List<String> components, String sprint, Instant created, Instant updated, Instant resolved) {

    /** Where the task is counted: its epic, or its project when it has no epic. */
    public String container() { return epic != null ? epic : project; }

    public boolean done() { return "done".equals(cat); }

    /** The person in a role: a (assignee), t (tester) or r (reporter). */
    public String person(String role) {
        return switch (role) {
            case "a" -> assignee;
            case "t" -> tester;
            case "r" -> reporter;
            default -> throw new IllegalArgumentException("Unknown role " + role + ": use a, t or r");
        };
    }

    /** 1 = highest .. 4 = low; unknown priorities sort as medium. */
    public int prio() {
        if (priority == null) return 3;
        return switch (priority.toLowerCase()) {
            case "highest", "blocker", "critical" -> 1;
            case "high", "major" -> 2;
            case "low", "lowest", "minor", "trivial" -> 4;
            default -> 3;
        };
    }
}
