package com.plexus.sync;

import com.plexus.config.PlexusProperties;
import com.plexus.graph.Graph;
import com.plexus.model.Edge;
import com.plexus.model.Node;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

import static com.plexus.sync.Http.*;

/**
 * GitLab (REST v4): each repository of the group is matched to a component by name ("tariff-engine" = "Tariff Engine").
 * Authors of merged merge requests in the recent window get an inferred "supports" link to that component,
 * with a confidence that grows with the number of merge requests. People are matched by GitLab username = login.
 */
@Component
public class GitLabConnector implements Connector {
    private final PlexusProperties.GitLab cfg;

    public GitLabConnector(PlexusProperties props) { this.cfg = props.connectors().gitlab(); }

    @Override public String source() { return "gitlab"; }

    @Override public boolean enabled() { return cfg != null && cfg.enabled() && !blank(cfg.baseUrl()) && !blank(cfg.group()); }

    @Override
    public Batch fetch(Graph g) {
        RestClient http = client(cfg.baseUrl());
        String since = Instant.now().minus(Math.max(1, cfg.windowDays()), ChronoUnit.DAYS).toString();
        List<Edge> edges = new ArrayList<>();
        for (Object o : pages(http, "/api/v4/groups/{g}/projects?include_subgroups=true&per_page=100&page={p}", cfg.group())) {
            Map<String, Object> project = map(o);
            Optional<Node> comp = g.resolve("component", str(project.get("path")))
                    .or(() -> g.resolve("component", str(project.get("name"))));
            if (comp.isEmpty()) continue;
            Map<String, Integer> byAuthor = new HashMap<>();
            for (Object mr : pages(http, "/api/v4/projects/{id}/merge_requests?state=merged&updated_after={since}&per_page=100&page={p}",
                    str(project.get("id")), since))
                byAuthor.merge(str(map(map(mr).get("author")).get("username")), 1, Integer::sum);
            byAuthor.forEach((login, n) -> {
                if (n < cfg.minMergeRequests()) return;
                g.byLogin(login).ifPresent(p -> edges.add(Edge.inferred(p.id(), comp.get().id(), "supports", Math.min(95, 40 + 5 * n))));
            });
        }
        return new Batch(List.of(), edges);
    }

    /** Follows GitLab's X-Next-Page header. The last template variable is the page number. */
    private List<Object> pages(RestClient http, String uri, Object... vars) {
        List<Object> all = new ArrayList<>();
        String page = "1";
        while (page != null && !page.isBlank()) {
            Object[] v = Arrays.copyOf(vars, vars.length + 1);
            v[vars.length] = page;
            ResponseEntity<List> r = http.get().uri(uri, v).header("PRIVATE-TOKEN", cfg.token()).retrieve().toEntity(List.class);
            all.addAll(list(r.getBody()));
            page = r.getHeaders().getFirst("X-Next-Page");
        }
        return all;
    }
}
