package com.detailforum.server.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * GitHub OAuth 앱과의 통신만 맡는다. 권한은 공개 정보 읽기(read:user)만 요청하고, 받은 GitHub 토큰은 저장하지 않는다.
 * app.github.client-id / client-secret 이 비어 있으면 GitHub 로그인을 끈다.
 */
@Component
public class GitHubOAuth {

    /** GitHub가 확인해 준 계정 */
    public record GitHubUser(long id, String login, String htmlUrl) {
    }

    private final ObjectMapper objectMapper;
    private final String clientId;
    private final String clientSecret;
    private final String callbackUrl;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public GitHubOAuth(ObjectMapper objectMapper,
                       @Value("${app.github.client-id:}") String clientId,
                       @Value("${app.github.client-secret:}") String clientSecret,
                       @Value("${app.github.callback-url:https://forum.rjsgud.com/api/auth/github/callback}") String callbackUrl) {
        this.objectMapper = objectMapper;
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.callbackUrl = callbackUrl;
    }

    public boolean enabled() {
        return !clientId.isBlank() && !clientSecret.isBlank();
    }

    public String authorizeUrl(String state) {
        return "https://github.com/login/oauth/authorize?client_id=" + enc(clientId)
                + "&redirect_uri=" + enc(callbackUrl) + "&scope=read%3Auser&allow_signup=true&state=" + enc(state);
    }

    /** 콜백의 code를 토큰으로 바꾸고 그 토큰으로 사용자를 확인한다. 실패하면 IllegalStateException */
    public GitHubUser exchange(String code) {
        try {
            String form = "client_id=" + enc(clientId) + "&client_secret=" + enc(clientSecret)
                    + "&code=" + enc(code) + "&redirect_uri=" + enc(callbackUrl);
            JsonNode token = send(HttpRequest.newBuilder(URI.create("https://github.com/login/oauth/access_token"))
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form)));
            String accessToken = token.path("access_token").asText("");
            if (accessToken.isEmpty()) throw new IllegalStateException("GitHub 토큰 교환 실패: " + token.path("error").asText());

            JsonNode user = send(HttpRequest.newBuilder(URI.create("https://api.github.com/user"))
                    .header("Accept", "application/vnd.github+json")
                    .header("Authorization", "Bearer " + accessToken)
                    .GET());
            if (!user.path("id").canConvertToLong() || user.path("login").asText("").isEmpty()) {
                throw new IllegalStateException("GitHub 사용자 정보를 읽지 못했습니다.");
            }
            return new GitHubUser(user.path("id").asLong(), user.path("login").asText(), user.path("html_url").asText());
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new IllegalStateException("GitHub와 통신하지 못했습니다.", e);
        }
    }

    private JsonNode send(HttpRequest.Builder request) throws Exception {
        HttpResponse<String> res = http.send(request.header("User-Agent", "forum-login").timeout(Duration.ofSeconds(5)).build(),
                HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() != 200) throw new IllegalStateException("GitHub 응답 " + res.statusCode());
        return objectMapper.readTree(res.body());
    }

    private static String enc(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
