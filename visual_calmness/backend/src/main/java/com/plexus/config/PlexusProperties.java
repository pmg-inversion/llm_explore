package com.plexus.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;
import java.util.Map;

@ConfigurationProperties(prefix = "plexus")
public record PlexusProperties(
        boolean sampleData,
        List<String> pathSkipIds,
        int hubThreshold,
        List<String> corsOrigins,
        Connectors connectors) {

    public record Connectors(Jira jira, GitLab gitlab, Confluence confluence, CorpDb corpdb) {}

    /** tasks: the task cache, fed from the same Jira. */
    public record Jira(boolean enabled, String baseUrl, String user, String token, List<String> projectKeys, JiraTasks tasks) {}

    /**
     * Fields differ between Jira sites: testerField (a user picker, e.g. customfield_10050), sprintField
     * (customfield_10020 on Jira Cloud), epicField ("parent" on current Jira, or the old Epic Link custom field).
     * fullEveryDays: how often an incremental sync turns into a full pass that also drops deleted tasks.
     */
    public record JiraTasks(boolean enabled, String jql, String testerField, String sprintField, String epicField, int fullEveryDays) {}

    public record GitLab(boolean enabled, String baseUrl, String token, String group, int windowDays, int minMergeRequests) {}

    public record Confluence(boolean enabled, String baseUrl, String user, String token, List<String> spaceKeys) {}

    public record CorpDb(boolean enabled, String url, String user, String password, Map<String, String> queries) {}

    public List<String> pathSkipIds() { return pathSkipIds == null ? List.of() : pathSkipIds; }

    public List<String> corsOrigins() { return corsOrigins == null ? List.of() : corsOrigins; }
}
