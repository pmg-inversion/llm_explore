package com.plexus.sync;

import com.plexus.config.PlexusProperties;
import com.plexus.graph.Graph;
import com.plexus.model.Edge;
import com.plexus.model.Node;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.*;

import static com.plexus.sync.Http.*;

/**
 * Confluence Cloud: each configured space becomes a subject area. A component is linked to the space
 * when the space has at least one page labelled with the component's name as a slug (e.g. "tariff-engine").
 */
@Component
public class ConfluenceConnector implements Connector {
    private final PlexusProperties.Confluence cfg;

    public ConfluenceConnector(PlexusProperties props) { this.cfg = props.connectors().confluence(); }

    @Override public String source() { return "confluence"; }

    @Override public boolean enabled() { return cfg != null && cfg.enabled() && !blank(cfg.baseUrl()); }

    @Override
    public Batch fetch(Graph g) {
        RestClient http = client(cfg.baseUrl());
        String auth = basic(cfg.user(), cfg.token());
        List<Node> nodes = new ArrayList<>();
        List<Edge> edges = new ArrayList<>();
        List<Node> components = g.nodes().stream().filter(n -> n.type().equals("component")).toList();
        for (String key : Objects.requireNonNullElse(cfg.spaceKeys(), List.<String>of())) {
            Map<String, Object> r = map(http.get().uri("/wiki/api/v2/spaces?keys={k}", key).header("Authorization", auth)
                    .retrieve().body(Map.class));
            List<Object> spaces = list(r.get("results"));
            if (spaces.isEmpty()) continue;
            String did = "confluence:" + key;
            nodes.add(Node.of(did, "domain", Objects.requireNonNullElse(str(map(spaces.get(0)).get("name")), key),
                    "Confluence space " + key, "confluence", key));
            for (Node c : components) {
                String cql = "space = \"" + key + "\" and label = \"" + slug(c.title()) + "\"";
                Map<String, Object> s = map(http.get().uri("/wiki/rest/api/content/search?cql={cql}&limit=1", cql)
                        .header("Authorization", auth).retrieve().body(Map.class));
                if (!list(s.get("results")).isEmpty()) edges.add(Edge.imported(c.id(), did, "area"));
            }
        }
        return new Batch(nodes, edges);
    }
}
