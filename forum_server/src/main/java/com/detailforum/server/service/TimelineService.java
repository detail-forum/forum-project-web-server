package com.detailforum.server.service;

import com.detailforum.server.dto.MogakcoDTO;
import com.detailforum.server.entity.Post;
import com.detailforum.server.entity.Users;
import com.detailforum.server.exception.ResourceNotFoundException;
import com.detailforum.server.repository.ActivityRepository;
import com.detailforum.server.repository.PostRepository;
import com.detailforum.server.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/** 한 사람의 최근 기록을 한 줄로: 끝낸 모각코 활동 + 쓴 글 + GitHub 공개 활동. 누구나 볼 수 있다. */
@Service
@RequiredArgsConstructor
public class TimelineService {

    /** GitHub 공개 이벤트 API가 주는 기간과 맞춘다 */
    static final int DAYS = 90;

    private final UserRepository userRepository;
    private final ActivityRepository activityRepository;
    private final PostRepository postRepository;
    private final ActivityService activityService;
    private final GitHubActivity gitHub;

    @Transactional(readOnly = true)
    public MogakcoDTO.Timeline timeline(String username) {
        Users user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("사용자를 찾을 수 없습니다."));
        LocalDateTime since = SessionService.now().minusDays(DAYS);
        List<MogakcoDTO.TimelineItem> items = new ArrayList<>();

        activityRepository.findByUser_IdAndCompletedAtAfterOrderByCompletedAtDesc(user.getId(), since).forEach(a -> {
            MogakcoDTO.Activity dto = activityService.toDto(a);
            items.add(new MogakcoDTO.TimelineItem("ACTIVITY", dto.completedAt(), dto.goal(), dto.result(),
                    dto.groupId() == null ? null : "/social-gathering/" + dto.groupId(), dto.groupName()));
        });

        for (Post post : postRepository.findByUser_IdAndIsDeletedFalseAndCreatedTimeAfterOrderByCreatedTimeDesc(user.getId(), since)) {
            // 모임 밖에 공개하지 않은 모임 글은 다른 사람의 타임라인에 내보내지 않는다.
            if (post.getGroup() != null && !post.isPublic()) continue;
            items.add(new MogakcoDTO.TimelineItem("POST", post.getCreatedTime(), post.getTitle(), null,
                    "/posts/" + post.getId(), post.getGroup() == null ? null : post.getGroup().getName()));
        }

        // 사용자가 적는 github_link가 아니라 GitHub 로그인으로 확인한 계정만 쓴다 (남의 활동을 내 것처럼 보이지 않게).
        Optional<String> login = Optional.ofNullable(user.getGithubLogin());
        boolean gitHubOk = true;
        if (login.isPresent()) {
            Optional<List<MogakcoDTO.TimelineItem>> events = gitHub.recent(login.get());
            gitHubOk = events.isPresent();
            events.ifPresent(list -> list.stream().filter(i -> i.at().isAfter(since)).forEach(items::add));
        }

        items.sort(Comparator.comparing(MogakcoDTO.TimelineItem::at).reversed());
        return new MogakcoDTO.Timeline(login.orElse(null), gitHubOk, DAYS, items);
    }
}
