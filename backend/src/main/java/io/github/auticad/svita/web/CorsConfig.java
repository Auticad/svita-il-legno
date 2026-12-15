package io.github.auticad.svita.web;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** CORS per sviluppo (Vite su qualsiasi porta locale) e per il frontend ospitato su GitHub Pages. */
@Configuration
public class CorsConfig {
    @Bean
    WebMvcConfigurer corsConfigurer(@Value("${svita.cors.origin-patterns}") String[] patterns) {
        return new WebMvcConfigurer() {
            @Override
            public void addCorsMappings(CorsRegistry r) {
                r.addMapping("/api/**").allowedOriginPatterns(patterns).allowedMethods("GET", "POST", "OPTIONS");
            }
        };
    }
}
