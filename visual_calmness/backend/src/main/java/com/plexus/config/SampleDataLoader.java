package com.plexus.config;

import com.plexus.graph.GraphService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;

/** Loads the fictional sample company into an empty database, then builds the in-memory graph. */
@Component
public class SampleDataLoader implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(SampleDataLoader.class);
    private final PlexusProperties props;
    private final DataSource dataSource;
    private final JdbcClient jdbc;
    private final GraphService graphs;

    public SampleDataLoader(PlexusProperties props, DataSource dataSource, JdbcClient jdbc, GraphService graphs) {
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
        graphs.reload();
        log.info("Graph ready: {} entities", graphs.graph().size());
    }
}
