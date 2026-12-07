package com.detailforum.server.service;

import com.detailforum.server.dto.MogakcoDTO;
import com.detailforum.server.entity.Group;
import com.detailforum.server.entity.Post;
import com.detailforum.server.entity.Users;
import com.detailforum.server.repository.GroupRepository;
import com.detailforum.server.repository.PostRepository;
import com.detailforum.server.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class TimelineTest {

    @Autowired private TimelineService timelineService;
    @Autowired private ActivityService activityService;
    @Autowired private UserRepository userRepository;
    @Autowired private PostRepository postRepository;
    @Autowired private GroupRepository groupRepository;
    // 테스트에서 실제 GitHub를 부르지 않는다.
    @MockitoBean private GitHubActivity gitHub;

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void mergesActivitiesPostsAndGitHubNewestFirstWithoutPrivateGroupPosts() {
        Users user = userRepository.save(Users.builder().username("tluser").password("hash").nickname("tluser")
                .email("tl@example.com").emailVerified(true).githubLink("https://github.com/someone-else").githubLogin("tl-octo").build());
        Group group = groupRepository.save(Group.builder().name("타임라인 모임").owner(user).build());
        postRepository.save(Post.builder().title("공개 글입니다").body("본문").user(user).build());
        postRepository.save(Post.builder().title("모임 안에서만 보는 글").body("본문").user(user).group(group).isPublic(false).build());

        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("tluser", null, List.of()));
        Long done = activityService.start(new MogakcoDTO.StartActivity("끝낸 목표", null));
        activityService.complete(done, new MogakcoDTO.CompleteActivity("결과"));
        activityService.start(new MogakcoDTO.StartActivity("진행 중 목표", null));

        var now = SessionService.now();
        when(gitHub.recent("tl-octo")).thenReturn(Optional.of(List.of(
                new MogakcoDTO.TimelineItem("GITHUB", now.plusMinutes(1), "me/app에 push", null, "https://github.com/me/app", null),
                new MogakcoDTO.TimelineItem("GITHUB", now.minusDays(120), "오래된 push", null, "https://github.com/me/app", null))));

        MogakcoDTO.Timeline timeline = timelineService.timeline("tluser");

        assertThat(timeline.gitHubLogin()).isEqualTo("tl-octo");
        assertThat(timeline.gitHubOk()).isTrue();
        assertThat(timeline.items()).extracting(MogakcoDTO.TimelineItem::title)
                .contains("me/app에 push", "끝낸 목표", "공개 글입니다")
                .doesNotContain("모임 안에서만 보는 글", "진행 중 목표", "오래된 push");
        assertThat(timeline.items().get(0).title()).isEqualTo("me/app에 push");

        // GitHub에서 못 가져와도 나머지 기록은 보여 준다.
        when(gitHub.recent("tl-octo")).thenReturn(Optional.empty());
        MogakcoDTO.Timeline offline = timelineService.timeline("tluser");
        assertThat(offline.gitHubOk()).isFalse();
        assertThat(offline.items()).extracting(MogakcoDTO.TimelineItem::title).contains("끝낸 목표", "공개 글입니다");
    }
}
