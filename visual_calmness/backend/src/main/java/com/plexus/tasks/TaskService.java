package com.plexus.tasks;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Holds the current task snapshot, like GraphService does for the graph. A sync swaps in a new one; it is also
 * rebuilt every few hours so that "days ago" and the activity window stay true without a sync.
 */
@Service
public class TaskService {
    private static final Logger log = LoggerFactory.getLogger(TaskService.class);
    private final TaskRepository repo;
    private final AtomicReference<TaskIndex> current = new AtomicReference<>();

    public TaskService(TaskRepository repo) { this.repo = repo; }

    public TaskIndex index() {
        TaskIndex i = current.get();
        if (i == null) {
            reload();
            i = current.get();
        }
        return i;
    }

    @Scheduled(fixedDelayString = "${plexus.tasks.refresh:PT6H}", initialDelayString = "${plexus.tasks.refresh:PT6H}")
    public synchronized void reload() {
        TaskIndex i = new TaskIndex(repo.loadAll(), Instant.now());
        current.set(i);
        log.info("Task cache: {} tasks", i.size());
    }
}
