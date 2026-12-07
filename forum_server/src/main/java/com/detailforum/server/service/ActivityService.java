package com.detailforum.server.service;

import com.detailforum.server.dto.MogakcoDTO;
import com.detailforum.server.entity.Activity;
import com.detailforum.server.entity.GroupSession;
import com.detailforum.server.entity.Users;
import com.detailforum.server.exception.ApplicationBadRequestException;
import com.detailforum.server.exception.ApplicationUnauthorizedException;
import com.detailforum.server.exception.ResourceNotFoundException;
import com.detailforum.server.repository.ActivityRepository;
import com.detailforum.server.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** 활동 기록(목표 → 결과)과 잔디. 혼자 하든 모각코 일정에서 하든 같은 기록으로 쌓는다. */
@Service
@RequiredArgsConstructor
public class ActivityService {

    /** 잔디로 보여 줄 기간 (12주) */
    static final int GRASS_DAYS = 84;
    /** 프로필에서 보여 줄 기간 (1년, GitHub 프로필처럼) */
    static final int PROFILE_DAYS = 365;

    private final ActivityRepository activityRepository;
    private final SessionService sessionService;
    private final CurrentUser currentUser;
    private final UserRepository userRepository;

    @Transactional
    public Long start(MogakcoDTO.StartActivity dto) {
        Users user = currentUser.require();
        if (activityRepository.findFirstByUser_IdAndCompletedAtIsNullOrderByStartedAtDesc(user.getId()).isPresent()) {
            throw new ApplicationBadRequestException("진행 중인 활동을 먼저 끝내 주세요.");
        }
        GroupSession session = dto.sessionId() == null ? null : sessionService.requireJoinedOpenSession(dto.sessionId(), user);
        return activityRepository.save(Activity.builder()
                .user(user)
                .session(session)
                .goal(dto.goal().trim())
                .startedAt(SessionService.now())
                .build()).getId();
    }

    @Transactional
    public void complete(Long activityId, MogakcoDTO.CompleteActivity dto) {
        Activity activity = ownActivity(activityId, "끝낼");
        if (activity.getCompletedAt() != null) {
            throw new ApplicationBadRequestException("이미 끝난 활동입니다.");
        }
        activity.setResult(blankToNull(dto == null ? null : dto.result()));
        activity.setCompletedAt(SessionService.now());
    }

    /** 오타 고치기: 목표와 (끝난 활동이면) 결과 글만 바꾼다. */
    @Transactional
    public void update(Long activityId, MogakcoDTO.UpdateActivity dto) {
        Activity activity = ownActivity(activityId, "고칠");
        activity.setGoal(dto.goal().trim());
        if (activity.getCompletedAt() != null) {
            activity.setResult(blankToNull(dto.result()));
        }
    }

    /** 진행 중이든 끝났든 지운다. 그날 잔디에서도 빠진다. */
    @Transactional
    public void delete(Long activityId) {
        activityRepository.delete(ownActivity(activityId, "지울"));
    }

    private Activity ownActivity(Long activityId, String verb) {
        Users user = currentUser.require();
        Activity activity = activityRepository.findById(activityId)
                .orElseThrow(() -> new ResourceNotFoundException("활동을 찾을 수 없습니다."));
        if (!activity.getUser().getId().equals(user.getId())) {
            throw new ApplicationUnauthorizedException("본인의 활동만 " + verb + " 수 있습니다.");
        }
        return activity;
    }

    private static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    @Transactional(readOnly = true)
    public MogakcoDTO.Me me() {
        Users user = currentUser.require();
        LocalDate today = SessionService.now().toLocalDate();
        LocalDate first = today.minusDays(GRASS_DAYS - 1);
        List<LocalDateTime> done = activityRepository.findCompletedTimes(user.getId(), first.atStartOfDay());
        MogakcoDTO.Activity current = activityRepository
                .findFirstByUser_IdAndCompletedAtIsNullOrderByStartedAtDesc(user.getId())
                .map(this::toDto).orElse(null);
        return new MogakcoDTO.Me(current, grass(done, first, today), streak(done, today));
    }

    /** 공개 프로필: 누구나 볼 수 있다. 진행 중인 활동은 빼고 끝낸 기록만 보여 준다. */
    @Transactional(readOnly = true)
    public MogakcoDTO.Profile profile(String username) {
        Users user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("사용자를 찾을 수 없습니다."));
        LocalDate today = SessionService.now().toLocalDate();
        LocalDate first = today.minusDays(PROFILE_DAYS - 1);
        List<LocalDateTime> done = activityRepository.findCompletedTimes(user.getId(), first.atStartOfDay());
        List<MogakcoDTO.Activity> recent = activityRepository
                .findByUser_IdAndCompletedAtIsNotNullOrderByCompletedAtDesc(user.getId(), PageRequest.of(0, 10))
                .stream().map(this::toDto).toList();
        return new MogakcoDTO.Profile(grass(done, first, today), streak(done, today), recent);
    }

    @Transactional(readOnly = true)
    public List<MogakcoDTO.Activity> feed() {
        return activityRepository.findRecentCompleted(PageRequest.of(0, 20)).stream().map(this::toDto).toList();
    }

    /** first부터 today까지 하루도 빠짐없이, 그날 끝낸 활동 수 */
    static List<MogakcoDTO.Day> grass(Collection<LocalDateTime> completed, LocalDate first, LocalDate today) {
        Map<LocalDate, Long> perDay = completed.stream()
                .collect(Collectors.groupingBy(LocalDateTime::toLocalDate, Collectors.counting()));
        List<MogakcoDTO.Day> days = new ArrayList<>();
        for (LocalDate d = first; !d.isAfter(today); d = d.plusDays(1)) {
            days.add(new MogakcoDTO.Day(d, perDay.getOrDefault(d, 0L).intValue()));
        }
        return days;
    }

    /** 오늘까지 연속으로 활동한 일수. 오늘 아직 안 했으면 어제까지를 센다 (하루가 끝나기 전에 끊기지 않게). */
    static int streak(Collection<LocalDateTime> completed, LocalDate today) {
        var days = completed.stream().map(LocalDateTime::toLocalDate)
                .collect(Collectors.toMap(Function.identity(), d -> true, (a, b) -> a));
        LocalDate d = days.containsKey(today) ? today : today.minusDays(1);
        int count = 0;
        while (days.containsKey(d)) {
            count++;
            d = d.minusDays(1);
        }
        return count;
    }

    MogakcoDTO.Activity toDto(Activity a) {
        GroupSession s = a.getSession();
        return new MogakcoDTO.Activity(
                a.getId(), a.getUser().getUsername(), a.getUser().getNickname(), a.getGoal(), a.getResult(),
                a.getStartedAt(), a.getCompletedAt(),
                s == null ? null : s.getId(), s == null ? null : s.getTitle(),
                s == null ? null : s.getGroup().getId(), s == null ? null : s.getGroup().getName());
    }
}
