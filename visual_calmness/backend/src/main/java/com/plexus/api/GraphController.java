package com.plexus.api;

import com.plexus.config.PlexusProperties;
import com.plexus.graph.Graph;
import com.plexus.graph.GraphRepository;
import com.plexus.graph.GraphService;
import com.plexus.graph.Views.*;
import com.plexus.model.Edge;
import com.plexus.model.Meta;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api")
public class GraphController {
    private final GraphService graphs;
    private final GraphRepository repo;
    private final PlexusProperties props;

    public GraphController(GraphService graphs, GraphRepository repo, PlexusProperties props) {
        this.graphs = graphs;
        this.repo = repo;
        this.props = props;
    }

    /** taskLayer: index of the layer that holds Jira tasks rather than entities. */
    public record MetaView(Map<String, Meta.TypeInfo> types, List<String> layers, Map<String, List<String>> links, int taskLayer) {}

    @GetMapping("/meta")
    public MetaView meta() { return new MetaView(Meta.TYPES, Meta.LAYERS, Meta.LINKS, Meta.TASK_LAYER); }

    /** Every entity and link in compact form: for the 3D view, the catalogue and client-side peeking. */
    @GetMapping("/graph")
    public GraphDump graph() { return graphs.graph().dump(); }

    @GetMapping("/search")
    public List<NodeRef> search(@RequestParam String q, @RequestParam(defaultValue = "20") int limit) {
        return graphs.graph().search(q, Math.min(limit, 100));
    }

    @GetMapping("/nodes/{id}")
    public Details details(@PathVariable String id) { return graphs.graph().details(id); }

    @GetMapping("/nodes/{id}/plex")
    public Plex plex(@PathVariable String id) { return graphs.graph().plex(id); }

    @GetMapping("/nodes/{id}/around")
    public Around around(@PathVariable String id, @RequestParam(defaultValue = "2") int depth) {
        return graphs.graph().around(id, depth, props.hubThreshold());
    }

    @GetMapping("/route")
    public Route route(@RequestParam String from, @RequestParam String to) {
        if (from.equals(to)) throw new IllegalArgumentException("Start and target are the same entity");
        Set<String> skip = new HashSet<>(props.pathSkipIds());
        skip.remove(to);
        return graphs.graph().route(from, to, skip);
    }

    public record NotesBody(String notes) {}

    @PutMapping("/nodes/{id}/notes")
    public Details notes(@PathVariable String id, @RequestBody NotesBody body) {
        graphs.graph().node(id);
        repo.updateNotes(id, body.notes() == null || body.notes().isBlank() ? null : body.notes().trim());
        graphs.reload();
        return graphs.graph().details(id);
    }

    public record NewLink(@NotBlank String src, @NotBlank String dst, @NotBlank String type) {}

    /** A link added by a person; it is never overwritten by a sync. */
    @PostMapping("/links")
    public ResponseEntity<Details> link(@RequestBody NewLink body) {
        Graph g = graphs.graph();
        g.node(body.src());
        g.node(body.dst());
        if (!body.type().equals("parent") && !Meta.LINKS.containsKey(body.type()))
            throw new IllegalArgumentException("Unknown link type " + body.type());
        repo.upsertEdges(List.of(new Edge(body.src(), body.dst(), body.type(), 0, "manual")), "manual");
        graphs.reload();
        return ResponseEntity.ok(graphs.graph().details(body.src()));
    }
}
