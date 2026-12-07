package com.detailforum.server.service;

import com.detailforum.server.dto.MogakcoDTO;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * GitHub 공개 활동(push·PR·새 저장소). GitHub 로그인으로 확인한 아이디로 공개 이벤트 API를 부른다.
 * 공개 이벤트 API는 최근 90일, 최대 300개까지만 준다.
 * shortcut: 서버 메모리에 사용자별 10분 캐시. 토큰 없이는 서버 IP당 시간당 60번이라 사용자가 늘면 app.github.token을 넣는다.
 */
@Slf4j
@Component
public class GitHubActivity {

    private static final Duration CACHE_FOR = Duration.ofMinutes(10);

    private record Cached(Instant at, List<MogakcoDTO.TimelineItem> items) {
    }

    private final ObjectMapper objectMapper;
    private final String token;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    public GitHubActivity(ObjectMapper objectMapper, @Value("${app.github.token:}") String token) {
        this.objectMapper = objectMapper;
        this.token = token;
    }

    /** 가져오지 못하면(한도 초과, 없는 사용자, 네트워크) 빈 Optional */
    public Optional<List<MogakcoDTO.TimelineItem>> recent(String login) {
        Cached hit = cache.get(login.toLowerCase());
        if (hit != null && hit.at().plus(CACHE_FOR).isAfter(Instant.now())) return Optional.of(hit.items());
        try {
            HttpRequest.Builder req = HttpRequest.newBuilder(URI.create("https://api.github.com/users/" + login + "/events/public?per_page=100"))
                    .timeout(Duration.ofSeconds(5))
                    .header("Accept", "application/vnd.github+json")
                    .header("User-Agent", "forum-timeline");
            if (!token.isBlank()) req.header("Authorization", "Bearer " + token);
            HttpResponse<String> res = http.send(req.build(), HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                log.warn("GitHub 이벤트 조회 실패 {}: {}", login, res.statusCode());
                return Optional.empty();
            }
            List<MogakcoDTO.TimelineItem> items = parse(objectMapper.readTree(res.body()));
            cache.put(login.toLowerCase(), new Cached(Instant.now(), items));
            return Optional.of(items);
        } catch (Exception e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            log.warn("GitHub 이벤트 조회 실패 {}: {}", login, e.getMessage());
            return Optional.empty();
        }
    }

    /** 공개 이벤트 배열에서 타임라인에 보여 줄 것만 고른다 (push, PR 열기·머지, 새 저장소). */
    static List<MogakcoDTO.TimelineItem> parse(JsonNode events) {
        List<MogakcoDTO.TimelineItem> items = new ArrayList<>();
        for (JsonNode e : events) {
            String repo = e.path("repo").path("name").asText();
            LocalDateTime at = LocalDateTime.ofInstant(Instant.parse(e.path("created_at").asText()), SessionService.SEOUL);
            JsonNode p = e.path("payload");
            switch (e.path("type").asText()) {
                case "PushEvent" -> {
                    String branch = p.path("ref").asText().replaceFirst("^refs/heads/", "");
                    // 커밋 목록은 빠져 있을 수 있다 (GitHub가 payload를 줄였다). 있으면 메시지 첫 줄을 보여 준다.
                    List<String> messages = new ArrayList<>();
                    p.path("commits").forEach(c -> messages.add(c.path("message").asText().lines().findFirst().orElse("")));
                    String title = messages.isEmpty()
                            ? repo + "에 push" + (branch.isEmpty() ? "" : " (" + branch + ")")
                            : repo + "에 커밋 " + messages.size() + "개 push";
                    String head = p.path("head").asText();
                    String url = head.isEmpty() ? "https://github.com/" + repo : "https://github.com/" + repo + "/commit/" + head;
                    items.add(new MogakcoDTO.TimelineItem("GITHUB", at, title,
                            messages.isEmpty() ? null : String.join("\n", messages.subList(0, Math.min(3, messages.size()))), url, null));
                }
                case "PullRequestEvent" -> {
                    String action = p.path("action").asText();
                    if (!"opened".equals(action) && !"closed".equals(action)) continue;
                    // GitHub가 payload를 줄여 제목·머지 여부·웹 주소가 빠질 수 있다. 번호로 만들고, 있으면 쓴다.
                    JsonNode pr = p.path("pull_request");
                    String number = pr.path("number").asText(p.path("number").asText());
                    String verb = "opened".equals(action) ? "열기" : pr.path("merged").asBoolean() ? "머지" : "닫힘";
                    String title = pr.path("title").asText("");
                    items.add(new MogakcoDTO.TimelineItem("GITHUB", at,
                            "PR #" + number + " " + verb + (title.isEmpty() ? "" : ": " + title), repo,
                            pr.path("html_url").asText("https://github.com/" + repo + "/pull/" + number), null));
                }
                case "CreateEvent" -> {
                    if (!"repository".equals(p.path("ref_type").asText())) continue;
                    items.add(new MogakcoDTO.TimelineItem("GITHUB", at, "새 저장소 " + repo,
                            p.path("description").isTextual() ? p.path("description").asText() : null, "https://github.com/" + repo, null));
                }
                default -> {
                }
            }
        }
        return items;
    }
}
