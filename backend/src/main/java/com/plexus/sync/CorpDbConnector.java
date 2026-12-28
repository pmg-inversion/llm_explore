package com.plexus.sync;

import com.plexus.config.PlexusProperties;
import com.plexus.graph.Graph;
import com.plexus.model.Edge;
import com.plexus.model.Node;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.stereotype.Component;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;

import static com.plexus.sync.Http.blank;
import static com.plexus.sync.Http.slug;

/**
 * The corporate database: products, components, org structure, employees, clients.
 * Read-only; each query in plexus.connectors.corpdb.queries is optional and its column names are the contract.
 * For Oracle, add the ojdbc driver to pom.xml and point CORPDB_URL at it.
 */
@Component
public class CorpDbConnector implements Connector {
    private final PlexusProperties.CorpDb cfg;

    public CorpDbConnector(PlexusProperties props) { this.cfg = props.connectors().corpdb(); }

    @Override public String source() { return "corpdb"; }

    @Override public boolean enabled() { return cfg != null && cfg.enabled() && !blank(cfg.url()); }

    @Override
    public Batch fetch(Graph g) {
        JdbcClient db = JdbcClient.create(new DriverManagerDataSource(cfg.url(), cfg.user(), cfg.password()));
        Map<String, String> q = Objects.requireNonNullElse(cfg.queries(), Map.of());
        List<Node> nodes = new ArrayList<>();
        List<Edge> edges = new ArrayList<>();

        rows(db, q.get("products"), rs -> nodes.add(node("product", rs)));
        rows(db, q.get("departments"), rs -> {
            nodes.add(node("dept", rs));
            parent(edges, "dept", rs.getString("parent_id"), "dept", rs);
        });
        rows(db, q.get("components"), rs -> {
            nodes.add(node("component", rs));
            parent(edges, "component", rs.getString("parent_id"), "component", rs);
            parent(edges, "product", rs.getString("product_id"), "component", rs);
        });
        rows(db, q.get("employees"), rs -> {
            Node n = node("employee", rs);
            nodes.add(new Node(n.id(), n.type(), n.title(), n.sub(), null, n.source(), n.externalId(),
                    rs.getString("email"), rs.getString("login")));
            parent(edges, "dept", rs.getString("parent_id"), "employee", rs);
        });
        rows(db, q.get("clients"), rs -> nodes.add(node("client", rs)));
        rows(db, q.get("client-products"), rs -> edges.add(Edge.imported(id("client", rs.getString("src")), id("product", rs.getString("dst")), "uses")));
        Set<String> platforms = new HashSet<>();
        rows(db, q.get("component-platforms"), rs -> {
            String platform = rs.getString("dst"), pid = id("env", slug(platform));
            if (platforms.add(pid)) nodes.add(Node.of(pid, "env", platform, "Platform", "corpdb", slug(platform)));
            edges.add(Edge.imported(id("component", rs.getString("src")), pid, "runs"));
        });
        return new Batch(nodes, edges);
    }

    private interface Row { void accept(ResultSet rs) throws SQLException; }

    private static void rows(JdbcClient db, String sql, Row row) {
        if (blank(sql)) return;
        db.sql(sql).query(rs -> { row.accept(rs); });
    }

    private static String id(String type, String key) { return "corpdb:" + type + ":" + key; }

    private static Node node(String type, ResultSet rs) throws SQLException {
        String key = rs.getString("id");
        return Node.of(id(type, key), type, rs.getString("title"), rs.getString("sub"), "corpdb", type + ":" + key);
    }

    private static void parent(List<Edge> edges, String parentType, String parentKey, String childType, ResultSet rs) throws SQLException {
        if (!blank(parentKey)) edges.add(Edge.imported(id(parentType, parentKey), id(childType, rs.getString("id")), "parent"));
    }
}
