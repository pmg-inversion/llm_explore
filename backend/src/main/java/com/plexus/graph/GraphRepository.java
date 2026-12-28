package com.plexus.graph;

import com.plexus.model.Edge;
import com.plexus.model.Node;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Repository
public class GraphRepository {
    private final JdbcClient jdbc;
    private final JdbcTemplate tpl;

    public GraphRepository(JdbcClient jdbc, JdbcTemplate tpl) {
        this.jdbc = jdbc;
        this.tpl = tpl;
    }

    public List<Node> loadNodes() {
        return jdbc.sql("select id, type, title, sub, notes, source, external_id, email, login from node order by type, title")
                .query((rs, i) -> new Node(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                        rs.getString(6), rs.getString(7), rs.getString(8), rs.getString(9)))
                .list();
    }

    public List<Edge> loadEdges() {
        return jdbc.sql("select src, dst, type, confidence, origin from edge order by id")
                .query((rs, i) -> new Edge(rs.getString(1), rs.getString(2), rs.getString(3), rs.getInt(4), rs.getString(5)))
                .list();
    }

    /** entity id -> attribute -> values, values in a stable order. */
    public Map<String, Map<String, List<String>>> loadAttrs() {
        Map<String, Map<String, List<String>>> out = new LinkedHashMap<>();
        jdbc.sql("select node_id, key, value from node_attr order by node_id, key, value")
                .query(rs -> {
                    out.computeIfAbsent(rs.getString(1), k -> new LinkedHashMap<>())
                            .computeIfAbsent(rs.getString(2), k -> new ArrayList<>()).add(rs.getString(3));
                });
        return out;
    }

    /** Replaces the values of the given attributes of an entity (other attributes stay). */
    public void replaceAttrs(String id, Map<String, List<String>> values) {
        values.forEach((key, vs) -> {
            jdbc.sql("delete from node_attr where node_id = :id and key = :k").param("id", id).param("k", key).update();
            vs.stream().distinct().forEach(v -> jdbc.sql("insert into node_attr (node_id, key, value) values (:id, :k, :v)")
                    .param("id", id).param("k", key).param("v", v).update());
        });
    }

    /** Upsert by id; people's notes are never overwritten by a sync. */
    public int upsertNodes(List<Node> nodes) {
        if (nodes.isEmpty()) return 0;
        tpl.batchUpdate("""
                insert into node (id, type, title, sub, source, external_id, email, login) values (?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (id) do update set type = excluded.type, title = excluded.title, sub = excluded.sub,
                  source = excluded.source, external_id = excluded.external_id,
                  email = coalesce(excluded.email, node.email), login = coalesce(excluded.login, node.login), updated_at = now()
                """, nodes, 500, (ps, n) -> {
            ps.setString(1, n.id());
            ps.setString(2, n.type());
            ps.setString(3, n.title());
            ps.setString(4, n.sub() == null ? "" : n.sub());
            ps.setString(5, n.source());
            ps.setString(6, n.externalId());
            ps.setString(7, n.email());
            ps.setString(8, n.login());
        });
        return nodes.size();
    }

    /** Upsert by (src, dst, type); a manual link always wins over an imported or inferred one. */
    public int upsertEdges(List<Edge> edges, String source) {
        if (edges.isEmpty()) return 0;
        tpl.batchUpdate("""
                insert into edge (src, dst, type, confidence, origin, source) values (?, ?, ?, ?, ?, ?)
                on conflict (src, dst, type) do update set
                  confidence = case when edge.origin = 'manual' then edge.confidence else excluded.confidence end,
                  origin     = case when edge.origin = 'manual' then edge.origin else excluded.origin end,
                  source     = case when edge.origin = 'manual' then edge.source else excluded.source end,
                  updated_at = now()
                """, edges, 500, (ps, e) -> {
            ps.setString(1, e.src());
            ps.setString(2, e.dst());
            ps.setString(3, e.type());
            ps.setInt(4, e.confidence());
            ps.setString(5, e.origin());
            ps.setString(6, source);
        });
        return edges.size();
    }

    public int updateNotes(String id, String notes) {
        return jdbc.sql("update node set notes = :notes, updated_at = now() where id = :id")
                .param("notes", notes).param("id", id).update();
    }

    public long startRun(String source) {
        return jdbc.sql("insert into sync_run (source) values (:s) returning id").param("s", source).query(Long.class).single();
    }

    public void finishRun(long id, String status, int nodes, int edges, String message) {
        jdbc.sql("update sync_run set finished_at = now(), status = :st, nodes = :n, edges = :e, message = :m where id = :id")
                .param("st", status).param("n", nodes).param("e", edges).param("m", message).param("id", id).update();
    }

    public record RunInfo(String source, String status, String startedAt, String finishedAt, int nodes, int edges, String message) {}

    public List<RunInfo> lastRuns() {
        return jdbc.sql("""
                select distinct on (source) source, status, started_at::text, finished_at::text, nodes, edges, message
                from sync_run order by source, started_at desc
                """).query((rs, i) -> new RunInfo(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                rs.getInt(5), rs.getInt(6), rs.getString(7))).list();
    }
}
