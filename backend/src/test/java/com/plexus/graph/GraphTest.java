package com.plexus.graph;

import com.plexus.model.Edge;
import com.plexus.model.Node;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class GraphTest {

    private static Node n(String id, String type) { return Node.of(id, type, id.toUpperCase(), "", "test", id); }

    private final Graph g = new Graph(
            List.of(n("prod", "product"), n("comp", "component"), n("mod", "component"), n("mod2", "component"),
                    n("ann", "employee"), n("bob", "employee"), n("pg", "env"), n("epic", "epic"), n("acme", "client")),
            List.of(Edge.imported("prod", "comp", "parent"), Edge.imported("comp", "mod", "parent"), Edge.imported("comp", "mod2", "parent"),
                    Edge.imported("ann", "comp", "supports"), Edge.inferred("bob", "pg", "knows", 70),
                    Edge.imported("comp", "pg", "runs"), Edge.imported("epic", "mod", "changes"),
                    Edge.imported("acme", "prod", "uses")));

    @Test
    void dumpCarriesAttributesOfKnownEntitiesOnly() {
        Graph a = new Graph(List.of(n("ann", "employee"), n("bob", "employee")), List.of(),
                Map.of("ann", Map.of("role", List.of("Development", "DevOps")), "ghost", Map.of("role", List.of("Testing"))));
        assertThat(a.dump().attrs()).containsOnlyKeys("ann");
        assertThat(a.attrs("ann").get("role")).containsExactly("Development", "DevOps");
        assertThat(a.attrs("bob")).isEmpty();
    }

    @Test
    void plexPlacesParentsChildrenLinksAndSiblings() {
        Views.Plex p = g.plex("mod");
        assertThat(p.parents()).containsExactly("comp");
        assertThat(p.siblings()).containsExactly("mod2");
        assertThat(p.groups()).extracting(Views.PlexGroup::label).containsExactly("Changed by");
    }

    @Test
    void routeFindsShortestPathsAndCountsThem() {
        Views.Route r = g.route("bob", "ann", Set.of());
        assertThat(r.none()).isFalse();
        assertThat(r.steps()).isEqualTo(3);
        assertThat(r.routes()).isEqualTo(1);
        assertThat(r.links()).extracting(Views.RouteLink::label).containsExactly("knows", "runs here", "supported by");
    }

    @Test
    void routeSkipsRootsAndReportsNoConnection() {
        assertThat(g.route("bob", "ann", Set.of("pg")).none()).isTrue();
    }

    @Test
    void componentWithOneSupporterIsFlagged() {
        assertThat(g.details("comp").insight().warn()).isTrue();
        assertThat(g.details("epic").insight().text()).contains("ACME");
    }

    @Test
    void resolveMatchesNamesIgnoringPunctuation() {
        assertThat(g.resolve("component", "c-o-m-p")).isPresent();
    }
}
