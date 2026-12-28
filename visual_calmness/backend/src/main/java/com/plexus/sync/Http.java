package com.plexus.sync;

import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.DefaultUriBuilderFactory;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/** Small helpers shared by the HTTP connectors. */
final class Http {
    private Http() {}

    static RestClient client(String baseUrl) {
        DefaultUriBuilderFactory f = new DefaultUriBuilderFactory(baseUrl.replaceAll("/+$", ""));
        f.setEncodingMode(DefaultUriBuilderFactory.EncodingMode.VALUES_ONLY);   // encodes '/' and quotes inside variables
        SimpleClientHttpRequestFactory rf = new SimpleClientHttpRequestFactory();
        rf.setConnectTimeout(10_000);
        rf.setReadTimeout(60_000);
        return RestClient.builder().uriBuilderFactory(f).requestFactory(rf).build();
    }

    static String basic(String user, String token) {
        return "Basic " + Base64.getEncoder().encodeToString((user + ":" + token).getBytes(StandardCharsets.UTF_8));
    }

    static String str(Object o) { return o == null ? null : o.toString(); }

    @SuppressWarnings("unchecked")
    static Map<String, Object> map(Object o) { return o instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of(); }

    @SuppressWarnings("unchecked")
    static List<Object> list(Object o) { return o instanceof List<?> l ? (List<Object>) l : List.of(); }

    static boolean blank(String s) { return s == null || s.isBlank(); }

    static String slug(String s) { return s.toLowerCase().replaceAll("[^\\p{L}\\p{N}]+", "-").replaceAll("^-|-$", ""); }
}
