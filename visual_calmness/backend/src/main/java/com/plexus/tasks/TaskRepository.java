package com.plexus.tasks;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@Repository
public class TaskRepository {
    private final JdbcClient jdbc;
    private final JdbcTemplate tpl;

    public TaskRepository(JdbcClient jdbc, JdbcTemplate tpl) {
        this.jdbc = jdbc;
        this.tpl = tpl;
    }

    /** A task as fetched from Jira, before it is cached: people and components already resolved to entity ids. */
    public record Row(String key, String project, String epic, String title, String type, String status, String jiraCategory,
                      String priority, String sprint, Instant created, Instant updated, Instant resolved,
                      String assignee, String tester, String reporter, List<String> components) {}

    public int count() { return jdbc.sql("select count(*) from task").query(Integer.class).single(); }

    public Map<String, String> statuses() {
        Map<String, String> m = new LinkedHashMap<>();
        jdbc.sql("select name, category from task_status order by category, name").query(rs -> { m.put(rs.getString(1), rs.getString(2)); });
        return m;
    }

    /** Every cached task, with its category resolved (mapping table first, Jira's category otherwise). */
    public List<Task> loadAll() {
        Map<String, List<String[]>> links = new HashMap<>();
        jdbc.sql("select task_key, role, entity_id from task_link order by task_key, role, entity_id")
                .query(rs -> { links.computeIfAbsent(rs.getString(1), k -> new ArrayList<>()).add(new String[]{rs.getString(2), rs.getString(3)}); });
        return jdbc.sql("""
                select t.key, t.title, t.type, t.status,
                       coalesce(s.category, case t.jira_category when 'done' then 'done' when 'new' then 'todo' else 'prog' end),
                       t.priority, t.project_id, t.epic_id, t.sprint, t.created_at, t.updated_at, t.resolved_at
                from task t left join task_status s on s.name = t.status
                order by t.key
                """).query((rs, i) -> {
            String key = rs.getString(1), a = null, te = null, r = null;
            List<String> comps = new ArrayList<>();
            for (String[] l : links.getOrDefault(key, List.of())) {
                switch (l[0]) {
                    case "assignee" -> a = l[1];
                    case "tester" -> te = l[1];
                    case "reporter" -> r = l[1];
                    default -> comps.add(l[1]);
                }
            }
            return new Task(key, rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
                    rs.getString(7), rs.getString(8), a, te, r, List.copyOf(comps), rs.getString(9),
                    inst(rs.getTimestamp(10)), inst(rs.getTimestamp(11)), inst(rs.getTimestamp(12)));
        }).list();
    }

    private static Instant inst(Timestamp t) { return t == null ? null : t.toInstant(); }

    private static Timestamp ts(Instant i) { return i == null ? null : Timestamp.from(i); }

    /** Upsert tasks by key and replace their links. */
    public void upsert(List<Row> rows) {
        if (rows.isEmpty()) return;
        tpl.batchUpdate("""
                insert into task (key, project_id, epic_id, title, type, status, jira_category, priority, sprint, created_at, updated_at, resolved_at, synced_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now())
                on conflict (key) do update set project_id = excluded.project_id, epic_id = excluded.epic_id, title = excluded.title,
                  type = excluded.type, status = excluded.status, jira_category = excluded.jira_category, priority = excluded.priority,
                  sprint = excluded.sprint, created_at = excluded.created_at, updated_at = excluded.updated_at,
                  resolved_at = excluded.resolved_at, synced_at = now()
                """, rows, 500, (ps, r) -> {
            ps.setString(1, r.key());
            ps.setString(2, r.project());
            ps.setString(3, r.epic());
            ps.setString(4, r.title());
            ps.setString(5, r.type());
            ps.setString(6, r.status());
            ps.setString(7, r.jiraCategory());
            ps.setString(8, r.priority());
            ps.setString(9, r.sprint());
            ps.setTimestamp(10, ts(r.created()));
            ps.setTimestamp(11, ts(r.updated()));
            ps.setTimestamp(12, ts(r.resolved()));
        });
        tpl.batchUpdate("delete from task_link where task_key = ?", rows, 500, (ps, r) -> ps.setString(1, r.key()));
        List<String[]> links = new ArrayList<>();
        for (Row r : rows) {
            if (r.assignee() != null) links.add(new String[]{r.key(), r.assignee(), "assignee"});
            if (r.tester() != null) links.add(new String[]{r.key(), r.tester(), "tester"});
            if (r.reporter() != null) links.add(new String[]{r.key(), r.reporter(), "reporter"});
            r.components().stream().distinct().forEach(c -> links.add(new String[]{r.key(), c, "component"}));
        }
        tpl.batchUpdate("insert into task_link (task_key, entity_id, role) values (?, ?, ?) on conflict do nothing", links, 1000,
                (ps, l) -> { ps.setString(1, l[0]); ps.setString(2, l[1]); ps.setString(3, l[2]); });
    }

    /** After a full sync: drop cached tasks of the synced projects that Jira no longer returns (deleted or moved). */
    public int deleteMissing(Collection<String> projectIds, Set<String> seen) {
        if (projectIds.isEmpty()) return 0;
        List<String> gone = jdbc.sql("select key from task where project_id in (:p)").param("p", projectIds)
                .query(String.class).list().stream().filter(k -> !seen.contains(k)).toList();
        tpl.batchUpdate("delete from task where key = ?", gone, 1000, (ps, k) -> ps.setString(1, k));
        return gone.size();
    }

    public Optional<Instant> highWater(String source) {
        return jdbc.sql("select high_water from task_sync where source = :s").param("s", source)
                .query((rs, i) -> inst(rs.getTimestamp(1))).optional().filter(Objects::nonNull);
    }

    public Optional<Instant> lastFull(String source) {
        return jdbc.sql("select last_full from task_sync where source = :s").param("s", source)
                .query((rs, i) -> inst(rs.getTimestamp(1))).optional().filter(Objects::nonNull);
    }

    public void setHighWater(String source, Instant hw, boolean full) {
        jdbc.sql("""
                insert into task_sync (source, high_water, last_full) values (:s, :h, case when :f then now() end)
                on conflict (source) do update set high_water = excluded.high_water,
                  last_full = case when :f then now() else task_sync.last_full end
                """).param("s", source).param("h", ts(hw)).param("f", full).update();
    }
}
