package com.plexus.config;

import com.plexus.graph.GraphService;
import com.plexus.tasks.TaskService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;

/**
 * Loads the fictional sample company into an empty database, then builds the in-memory graph and task cache.
 * Its Jira tasks load separately when the task table is empty and the sample company is there, so a database
 * created before the task layer existed gets them too.
 */
@Component
public class SampleDataLoader implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(SampleDataLoader.class);
    private final PlexusProperties props;
    private final DataSource dataSource;
    private final JdbcClient jdbc;
    private final GraphService graphs;
    private final TaskService tasks;

    public SampleDataLoader(PlexusProperties props, DataSource dataSource, JdbcClient jdbc, GraphService graphs, TaskService tasks) {
        this.tasks = tasks;
        this.props = props;
        this.dataSource = dataSource;
        this.jdbc = jdbc;
        this.graphs = graphs;
    }

    @Override
    public void run(ApplicationArguments args) {
        Integer count = jdbc.sql("select count(*) from node").query(Integer.class).single();
        if (props.sampleData() && count == 0) {
            new ResourceDatabasePopulator(new ClassPathResource("db/sample/sample-data.sql")).execute(dataSource);
            log.info("Loaded sample data");
        }
        Integer taskCount = jdbc.sql("select count(*) from task").query(Integer.class).single();
        Integer sample = jdbc.sql("select count(*) from node where id = 'jpg'").query(Integer.class).single();
        if (props.sampleData() && taskCount == 0 && sample > 0) {
            new ResourceDatabasePopulator(new ClassPathResource("db/sample/sample-tasks.sql")).execute(dataSource);
            log.info("Loaded sample tasks");
        }
        graphs.reload();
        log.info("Graph ready: {} entities", graphs.graph().size());
        tasks.reload();
    }
}
