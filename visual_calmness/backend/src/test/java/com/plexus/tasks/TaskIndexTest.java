package com.plexus.tasks;

import com.plexus.graph.Graph;
import com.plexus.model.Edge;
import com.plexus.model.Node;
import com.plexus.tasks.TaskViews.*;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TaskIndexTest {
    private static final Instant NOW = Instant.parse("2026-12-29T12:00:00Z");

    private static Node n(String id, String type) { return Node.of(id, type, id.toUpperCase(), "", "test", id); }

    private final Graph g = new Graph(
            List.of(n("dev", "dept"), n("ann", "employee"), n("bob", "employee"), n("eve", "employee"),
                    n("proj", "project"), n("ep1", "epic"), n("ep2", "epic"),
                    n("prod", "product"), n("core", "component"), n("mod", "component"), n("pg", "env"), n("acme", "client")),
            List.of(Edge.imported("dev", "ann", "parent"), Edge.imported("dev", "bob", "parent"),
                    Edge.imported("proj", "ep1", "parent"), Edge.imported("proj", "ep2", "parent"),
                    Edge.imported("prod", "core", "parent"), Edge.imported("core", "mod", "parent"),
                    Edge.imported("mod", "pg", "runs"), Edge.imported("acme", "proj", "client")),
            Map.of("core", Map.of("stack", List.of("Java"))));

    private static Instant ago(int d) { return NOW.minus(Duration.ofDays(d)); }

    private static Task t(String key, String cat, String epic, String a, String te, int resolvedAgo, String... comps) {
        return new Task(key, "Task " + key, "Task", cat.equals("done") ? "Done" : "Open", cat, "Medium", "proj", epic,
                a, te, "eve", List.of(comps), null, ago(60), ago(cat.equals("done") ? resolvedAgo : 3), cat.equals("done") ? ago(resolvedAgo) : null);
    }

    private final TaskIndex ix = new TaskIndex(List.of(
            t("P-1", "prog", "ep1", "ann", "bob", 0, "mod"),
            t("P-2", "blocked", "ep1", "ann", null, 0, "core"),
            t("P-3", "done", "ep1", "ann", "bob", 10, "mod"),
            t("P-10", "done", "ep2", "bob", null, 200),
            t("P-4", "todo", null, null, null, 0)), NOW);

    @Test
    void naturalOrderComparesNumbersByValue() {
        assertThat(TaskIndex.natural("PGP-9", "PGP-10")).isNegative();
        assertThat(TaskIndex.natural("2026 S3", "2026 S26")).isNegative();
        assertThat(TaskIndex.natural("2027 S1", "2026 S26")).isPositive();
        assertThat(TaskIndex.natural("abc", "ABC")).isZero();
    }

    @Test
    void windowKeepsOpenTasksAndThoseClosedRecently() {
        assertThat(ix.window(0)).extracting(Task::key).containsExactlyInAnyOrder("P-1", "P-2", "P-4");
        assertThat(ix.window(30)).extracting(Task::key).containsExactlyInAnyOrder("P-1", "P-2", "P-3", "P-4");
        assertThat(ix.window(-1)).hasSize(5);
    }

    @Test
    void rollupCountsTasksOntoPairsByStatus() {
        Rollup r = ix.rollup(30, g);
        assertThat(r.total()).isEqualTo(4);
        Map<String, int[]> m = new java.util.HashMap<>();
        r.rows().forEach(x -> m.put(x.r() + ":" + x.a() + ">" + x.b(), x.v()));
        assertThat(m.get("a:ann>ep1")).containsExactly(0, 1, 0, 1, 1);
        assertThat(m.get("t:bob>ep1")).containsExactly(0, 1, 0, 0, 1);
        assertThat(m.get("tot:proj>proj")).as("a task without an epic counts on its project").containsExactly(1, 0, 0, 0, 0);
        assertThat(m.get("comp:mod>ep1")).containsExactly(0, 1, 0, 0, 1);
        assertThat(m.get("prod:prod>ep1")).as("one product count per task, though two of its components").containsExactly(0, 1, 0, 1, 1);
        assertThat(m).doesNotContainKey("a:bob>ep2");   // closed 200 days ago
    }

    @Test
    void scopeFollowsTheEntityType() {
        assertThat(ix.window(-1).stream().filter(ix.scope(g, "dev", "a"))).extracting(Task::key).containsExactlyInAnyOrder("P-1", "P-2", "P-3", "P-10");
        assertThat(ix.window(-1).stream().filter(ix.scope(g, "acme", "a"))).hasSize(5);
        assertThat(ix.window(-1).stream().filter(ix.scope(g, "prod", "a"))).extracting(Task::key).containsExactlyInAnyOrder("P-1", "P-2", "P-3");
        assertThat(ix.window(-1).stream().filter(ix.scope(g, "pg", "a"))).extracting(Task::key).containsExactlyInAnyOrder("P-1", "P-3");
    }

    @Test
    void pagesAreMostUrgentFirstAndCountBeforeTheCategoryFilter() {
        TaskPage p = ix.page(g, "ann", "a", null, null, null, null, -1, 0, 2);
        assertThat(p.total()).isEqualTo(3);
        assertThat(p.items()).extracting(TaskView::key).containsExactly("P-2", "P-1");
        TaskPage done = ix.page(g, "proj", "a", null, null, "done", null, -1, 0, 50);
        assertThat(done.items()).extracting(TaskView::key).containsExactly("P-3", "P-10");
        assertThat(done.v()).containsExactly(1, 1, 0, 1, 2);
        assertThat(ix.page(g, null, "a", "proj", null, null, null, -1, 0, 50).items()).as("a project container: its tasks with no epic")
                .extracting(TaskView::key).containsExactly("P-4");
        assertThat(ix.page(g, null, "a", null, null, null, "bob", -1, 0, 50).total()).as("search matches people's names").isEqualTo(3);
    }

    @Test
    void summaryGivesRolesForPeople() {
        Summary s = ix.summary(g, "bob", "t", 30);
        assertThat(s.roles()).extracting(RoleCount::n).containsExactly(0, 2, 0);
        assertThat(s.total()).isEqualTo(2);
        assertThat(s.epics()).extracting(Count::id).containsExactly("ep1");
    }

    @Test
    void planeGroupsAndCapsBoxes() {
        Plane p = ix.plane(g, "epic", "a", 30, null);
        assertThat(p.total()).isEqualTo(4);
        PlaneGroup proj = p.root().list().get(0);
        assertThat(proj.ent()).isEqualTo("proj");
        assertThat(proj.list()).extracting(PlaneGroup::label).containsExactly("EP1", "No epic");
        assertThat(proj.cats()).containsExactly(1, 1, 0, 1, 1);

        Plane people = ix.plane(g, "people", "t", -1, "blocked");
        assertThat(people.root().list()).extracting(PlaneGroup::label).containsExactly("DEV", "No tester");
        assertThat(people.matches()).containsExactly("P-2");
        assertThat(people.root().list().get(1).items()).first().isEqualTo("P-2");

        Plane status = ix.plane(g, "status", "a", -1, null);
        assertThat(status.board()).isTrue();
        assertThat(status.root().list()).extracting(PlaneGroup::label).containsExactly("To do", "In progress", "Blocked", "Done");

        Plane tech = ix.plane(g, "tech", "a", -1, null);
        assertThat(tech.root().list()).extracting(PlaneGroup::label).as("modules inherit the stack").containsExactly("Java", "Not recorded");
        assertThatThrownBy(() -> ix.plane(g, "nope", "a", 0, null)).isInstanceOf(IllegalArgumentException.class);
    }
}
