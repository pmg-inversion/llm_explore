package com.plexus.api;

import com.plexus.sync.SyncService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/sync")
public class SyncController {
    private final SyncService sync;

    public SyncController(SyncService sync) { this.sync = sync; }

    @GetMapping
    public List<SyncService.Status> status() { return sync.status(); }

    @PostMapping("/{source}")
    public SyncService.Result run(@PathVariable String source) { return sync.run(source); }
}
