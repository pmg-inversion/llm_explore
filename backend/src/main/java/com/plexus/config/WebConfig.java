package com.plexus.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** CORS only matters when the Angular dev server runs on its own port; in Docker nginx serves both from one origin. */
@Configuration
public class WebConfig implements WebMvcConfigurer {
    private final PlexusProperties props;

    public WebConfig(PlexusProperties props) { this.props = props; }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        if (props.corsOrigins().isEmpty()) return;
        registry.addMapping("/api/**").allowedOrigins(props.corsOrigins().toArray(String[]::new))
                .allowedMethods("GET", "POST", "PUT", "DELETE");
    }
}
