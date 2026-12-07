package com.detailforum.server.service;

import com.detailforum.server.dto.MogakcoDTO;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class GitHubActivityTest {

    @Test
    void keepsPushPrAndNewRepoEventsInKoreanTime() throws Exception {
        String json = """
                [
                  {"type":"PushEvent","created_at":"2026-12-07T01:00:00Z","repo":{"name":"me/app"},
                   "payload":{"ref":"refs/heads/main","head":"abc123","commits":[{"message":"fix: 로그인\\n\\n본문"},{"message":"docs"}]}},
                  {"type":"PushEvent","created_at":"2026-12-06T01:00:00Z","repo":{"name":"me/app"},
                   "payload":{"ref":"refs/heads/dev","head":"def456"}},
                  {"type":"PullRequestEvent","created_at":"2026-12-05T01:00:00Z","repo":{"name":"me/app"},
                   "payload":{"action":"opened","pull_request":{"number":1,"title":"모각코 기능","html_url":"https://github.com/me/app/pull/1","merged":false}}},
                  {"type":"PullRequestEvent","created_at":"2026-12-05T02:00:00Z","repo":{"name":"me/app"},
                   "payload":{"action":"closed","pull_request":{"number":2,"title":"닫기만 함","merged":false}}},
                  {"type":"PullRequestEvent","created_at":"2026-12-05T03:00:00Z","repo":{"name":"me/app"},
                   "payload":{"action":"closed","pull_request":{"number":3,"title":"머지됨","html_url":"https://github.com/me/app/pull/3","merged":true}}},
                  {"type":"PullRequestEvent","created_at":"2026-12-05T04:00:00Z","repo":{"name":"me/app"},
                   "payload":{"action":"opened","number":28,"pull_request":{"id":1,"number":28,"url":"https://api.github.com/repos/me/app/pulls/28"}}},
                  {"type":"PullRequestEvent","created_at":"2026-12-05T05:00:00Z","repo":{"name":"me/app"},
                   "payload":{"action":"labeled","pull_request":{"number":28}}},
                  {"type":"CreateEvent","created_at":"2026-12-04T01:00:00Z","repo":{"name":"me/new"},
                   "payload":{"ref_type":"repository","description":"새 프로젝트"}},
                  {"type":"CreateEvent","created_at":"2026-12-04T02:00:00Z","repo":{"name":"me/new"},"payload":{"ref_type":"branch"}},
                  {"type":"WatchEvent","created_at":"2026-12-03T01:00:00Z","repo":{"name":"you/star"},"payload":{}}
                ]""";

        List<MogakcoDTO.TimelineItem> items = GitHubActivity.parse(new ObjectMapper().readTree(json));

        assertThat(items).extracting(MogakcoDTO.TimelineItem::title).containsExactly(
                "me/app에 커밋 2개 push", "me/app에 push (dev)", "PR #1 열기: 모각코 기능", "PR #2 닫힘: 닫기만 함",
                "PR #3 머지: 머지됨", "PR #28 열기", "새 저장소 me/new");
        // 줄어든 payload(제목·웹 주소 없음)는 번호로 주소를 만든다.
        assertThat(items.get(5).url()).isEqualTo("https://github.com/me/app/pull/28");
        assertThat(items.get(0).detail()).isEqualTo("fix: 로그인\ndocs");
        assertThat(items.get(0).url()).isEqualTo("https://github.com/me/app/commit/abc123");
        // UTC 01:00 → 한국 시간 10:00
        assertThat(items.get(0).at()).isEqualTo(LocalDateTime.of(2026, 12, 7, 10, 0));
        assertThat(items).allMatch(i -> i.type().equals("GITHUB"));
    }
}
