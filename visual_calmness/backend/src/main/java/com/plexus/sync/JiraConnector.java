package com.plexus.sync;

import com.plexus.config.PlexusProperties;
import com.plexus.graph.Graph;
import com.plexus.model.Edge;
import com.plexus.model.Node;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.*;

import static com.plexus.sync.Http.*;

/**
 * Jira Cloud (REST v3): projects become project entities, epics become epic entities under them.
 * Jira components on an epic become "changes" links to components of the same name;
 * the assignee becomes a "works on" link, matched to an employee by e-mail.
 */
@Component
public class JiraConnector implements Connector {
    private final PlexusProperties.Jira cfg;

    public JiraConnector(PlexusProperties props) { this.cfg = props.connectors().jira(); }

    @Override public String source() { return "jira"; }

    @Override public boolean enabled() { return cfg != null && cfg.enabled() && !blank(cfg.baseUrl()); }

    @Override
    public Batch fetch(Graph g) {
        RestClient http = client(cfg.baseUrl());
        String auth = basic(cfg.user(), cfg.token());
        List<Node> nodes = new ArrayList<>();
        List<Edge> edges = new ArrayList<>();
        for (String key : Objects.requireNonNullElse(cfg.projectKeys(), List.<String>of())) {
            Map<String, Object> p = map(http.get().uri("/rest/api/3/project/{key}", key).header("Authorization", auth)
                    .retrieve().body(Map.class));
            String pid = "jira:" + key;
            nodes.add(Node.of(pid, "project", Objects.requireNonNullElse(str(p.get("name")), key), "Jira project " + key, "jira", key));
            String next = null;
            do {
                Map<String, Object> body = new HashMap<>();
                body.put("jql", "project = \"" + key + "\" AND issuetype = Epic");
                body.put("fields", List.of("summary", "components", "assignee"));
                body.put("maxResults", 100);
                if (next != null) body.put("nextPageToken", next);
                Map<String, Object> r = map(http.post().uri("/rest/api/3/search/jql").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(Map.class));
                for (Object o : list(r.get("issues"))) {
                    Map<String, Object> issue = map(o), f = map(issue.get("fields"));
                    String ik = str(issue.get("key")), eid = "jira:" + ik;
                    nodes.add(Node.of(eid, "epic", Objects.requireNonNullElse(str(f.get("summary")), ik), "Epic " + ik, "jira", ik));
                    edges.add(Edge.imported(pid, eid, "parent"));
                    for (Object c : list(f.get("components")))
                        g.resolve("component", str(map(c).get("name"))).ifPresent(n -> edges.add(Edge.imported(eid, n.id(), "changes")));
                    g.byEmail(str(map(f.get("assignee")).get("emailAddress")))
                            .ifPresent(n -> edges.add(Edge.imported(n.id(), eid, "works")));
                }
                next = Boolean.TRUE.equals(r.get("isLast")) ? null : str(r.get("nextPageToken"));
            } while (next != null);
        }
        return new Batch(nodes, edges);
    }
}
