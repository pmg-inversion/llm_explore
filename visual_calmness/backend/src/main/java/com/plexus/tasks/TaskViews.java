package com.plexus.tasks;

import java.util.List;
import java.util.Map;

/**
 * Response shapes of the task API. Counts by status are always int[5] in the order
 * todo, prog (in progress), review (review / test), blocked, done.
 */
public final class TaskViews {
    private TaskViews() {}

    /** A task for the UI. Dates are whole days before now; resolved is null while the task is open. */
    public record TaskView(String key, String title, String type, String status, String cat, int prio,
                           String c, String p, String a, String t, String r, List<String> comps,
                           String sprint, int created, int updated, Integer resolved) {}

    public record Category(String id, String label) {}

    /** windows: the choices of the header filter, in days (0 = open only, -1 = all). jiraUrl: for links to issues, null if unknown. */
    public record TaskMeta(List<Category> categories, Map<String, String> statuses, int total, List<Integer> windows, String jiraUrl) {}

    /**
     * A combined link: tasks tying a to b. r = a, t, r (a is a person in that role, b a container: an epic, or a
     * project for tasks without one), comp (a is a component), prod (a is a product), tot (a = b = the container).
     */
    public record RollupRow(String a, String b, String r, int[] v) {}

    public record Rollup(int window, int total, List<RollupRow> rows) {}

    /** One page of a task list; v counts the whole list by status, before the category filter. */
    public record TaskPage(int total, int[] v, int page, int size, List<TaskView> items) {}

    public record Count(String id, int n, int open) {}

    public record RoleCount(String role, int n, int[] v) {}

    /**
     * What an entity has in Jira. roles is set for people and departments (one row per role); people and
     * epics are the busiest, in the role asked for.
     */
    public record Summary(String id, int total, int[] v, List<RoleCount> roles, List<Count> people, List<Count> epics) {}

    /**
     * A box of the task plane. key: an entity id, '=label' or '~' (none); ent: the entity, if the box is one.
     * items: the tasks shown (most urgent first, at most cap); full: every task of the box, in the same order.
     * cats: status counts of every task in the box and below it; icats: of its own tasks only.
     */
    public record PlaneGroup(String key, String ent, String label, int n, int[] cats, int[] icats,
                             List<String> items, List<String> full, int more, List<PlaneGroup> list) {}

    /** board: lay the top-level boxes out as columns, in order. matches: task keys matching q, if q was given. */
    public record Plane(String grouping, String label, boolean board, int cap, int total, int groups,
                        PlaneGroup root, Map<String, TaskView> tasks, List<String> matches) {}

    public record Grouping(String id, String label) {}
}
