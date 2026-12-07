package com.detailforum.server.service;

import com.detailforum.server.dto.MogakcoDTO;
import com.detailforum.server.entity.Group;
import com.detailforum.server.entity.GroupMember;
import com.detailforum.server.entity.Users;
import com.detailforum.server.exception.ApplicationBadRequestException;
import com.detailforum.server.exception.ApplicationUnauthorizedException;
import com.detailforum.server.repository.GroupMemberRepository;
import com.detailforum.server.repository.GroupRepository;
import com.detailforum.server.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class MogakcoTest {

    @Autowired private SessionService sessionService;
    @Autowired private ActivityService activityService;
    @Autowired private GroupRepository groupRepository;
    @Autowired private GroupMemberRepository groupMemberRepository;
    @Autowired private UserRepository userRepository;

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void onlyAdminsOpenSessionsAndJoiningAlsoJoinsTheGroup() {
        Users owner = saveUser("mgowner");
        Users outsider = saveUser("mgout");
        Group group = saveGroup(owner);
        LocalDateTime now = SessionService.now();

        loginAs("mgout");
        assertThatThrownBy(() -> sessionService.create(group.getId(), session(now, now.plusHours(2), null)))
                .isInstanceOf(ApplicationUnauthorizedException.class);

        loginAs("mgowner");
        assertThatThrownBy(() -> sessionService.create(group.getId(), session(now.plusHours(2), now.plusHours(1), null)))
                .isInstanceOf(ApplicationBadRequestException.class);
        // 정원 2명: 연 사람(주인)이 자동으로 1명을 차지한다.
        Long id = sessionService.create(group.getId(), session(now.minusMinutes(10), now.plusHours(2), 2));
        assertThat(only(sessionService.listOpenInGroup(group.getId())).joined()).isTrue();

        loginAs("mgout");
        MogakcoDTO.Session before = only(sessionService.listOpenInGroup(group.getId()));
        assertThat(before.ongoing()).isTrue();
        assertThat(before.joined()).isFalse();

        sessionService.join(id);
        assertThat(groupMemberRepository.existsByGroupIdAndUserId(group.getId(), outsider.getId())).isTrue();
        MogakcoDTO.Session after = only(sessionService.listOpen(7));
        assertThat(after.joined()).isTrue();
        assertThat(after.participantCount()).isEqualTo(2);
        assertThatThrownBy(() -> sessionService.join(id)).isInstanceOf(ApplicationBadRequestException.class);

        // 정원 2명이 찼다.
        saveUser("mglate");
        loginAs("mglate");
        assertThatThrownBy(() -> sessionService.join(id))
                .isInstanceOf(ApplicationBadRequestException.class).hasMessageContaining("정원");
    }

    @Test
    void activityLinksOnlyToJoinedSessionsAndCountsTowardStreak() {
        Users owner = saveUser("acowner");
        Group group = saveGroup(owner);
        LocalDateTime now = SessionService.now();
        loginAs("acowner");
        Long sessionId = sessionService.create(group.getId(), session(now.minusMinutes(5), now.plusHours(1), null));

        // 신청하지 않은 사람은 그 일정에 활동을 연결할 수 없다.
        saveUser("acstranger");
        loginAs("acstranger");
        assertThatThrownBy(() -> activityService.start(new MogakcoDTO.StartActivity("목표", sessionId)))
                .isInstanceOf(ApplicationBadRequestException.class);

        // 연 사람은 자동 참여라 바로 연결된다.
        loginAs("acowner");
        Long activityId = activityService.start(new MogakcoDTO.StartActivity("JPA N+1 잡기", sessionId));
        assertThatThrownBy(() -> activityService.start(new MogakcoDTO.StartActivity("두 번째", null)))
                .isInstanceOf(ApplicationBadRequestException.class);
        assertThat(activityService.me().current().goal()).isEqualTo("JPA N+1 잡기");

        saveUser("acother");
        loginAs("acother");
        assertThatThrownBy(() -> activityService.complete(activityId, new MogakcoDTO.CompleteActivity("남의 것")))
                .isInstanceOf(ApplicationUnauthorizedException.class);

        loginAs("acowner");
        activityService.complete(activityId, new MogakcoDTO.CompleteActivity("fetch join으로 해결"));
        MogakcoDTO.Me me = activityService.me();
        assertThat(me.current()).isNull();
        assertThat(me.streak()).isEqualTo(1);
        assertThat(me.days()).hasSize(ActivityService.GRASS_DAYS);
        assertThat(me.days().get(me.days().size() - 1).count()).isEqualTo(1);

        MogakcoDTO.Activity inFeed = activityService.feed().get(0);
        assertThat(inFeed.result()).isEqualTo("fetch join으로 해결");
        assertThat(inFeed.groupName()).isEqualTo(group.getName());

        // 다른 사람이 보는 프로필에도 같은 기록이 보인다 (로그인 없이).
        SecurityContextHolder.clearContext();
        MogakcoDTO.Profile profile = activityService.profile("acowner");
        assertThat(profile.streak()).isEqualTo(1);
        assertThat(profile.recent()).extracting(MogakcoDTO.Activity::goal).containsExactly("JPA N+1 잡기");
        assertThat(profile.days()).hasSize(ActivityService.PROFILE_DAYS);
        loginAs("acowner");

        // 오타는 본인만 고치고 지울 수 있다.
        loginAs("acother");
        assertThatThrownBy(() -> activityService.update(activityId, new MogakcoDTO.UpdateActivity("남이 고침", null)))
                .isInstanceOf(ApplicationUnauthorizedException.class);
        assertThatThrownBy(() -> activityService.delete(activityId))
                .isInstanceOf(ApplicationUnauthorizedException.class);
        loginAs("acowner");
        activityService.update(activityId, new MogakcoDTO.UpdateActivity("  JPA N+1 잡기 (수정)  ", " "));
        MogakcoDTO.Activity fixed = activityService.feed().get(0);
        assertThat(fixed.goal()).isEqualTo("JPA N+1 잡기 (수정)");
        assertThat(fixed.result()).isNull();
        assertThat(fixed.completedAt()).isNotNull();

        // 일정을 지워도 활동 기록은 남는다.
        sessionService.delete(sessionId);
        assertThat(activityService.feed().get(0).sessionId()).isNull();

        // 지우면 피드와 잔디·연속 기록에서도 빠진다.
        activityService.delete(activityId);
        assertThat(activityService.feed()).extracting(MogakcoDTO.Activity::id).doesNotContain(activityId);
        assertThat(activityService.me().streak()).isZero();
        assertThat(activityService.me().days().get(ActivityService.GRASS_DAYS - 1).count()).isZero();
    }

    @Test
    void streakKeepsYesterdayAliveUntilTodayEnds() {
        LocalDate today = LocalDate.of(2026, 11, 27);
        List<LocalDateTime> done = List.of(
                today.minusDays(1).atTime(21, 0), today.minusDays(2).atTime(9, 0), today.minusDays(2).atTime(22, 0),
                today.minusDays(4).atTime(10, 0));

        assertThat(ActivityService.streak(done, today)).isEqualTo(2);
        assertThat(ActivityService.streak(List.of(today.atTime(1, 0)), today)).isEqualTo(1);
        assertThat(ActivityService.streak(List.of(today.minusDays(2).atTime(1, 0)), today)).isZero();

        List<MogakcoDTO.Day> grass = ActivityService.grass(done, today.minusDays(3), today);
        assertThat(grass).extracting(MogakcoDTO.Day::count).containsExactly(0, 2, 1, 0);
    }

    private static MogakcoDTO.CreateSession session(LocalDateTime start, LocalDateTime end, Integer capacity) {
        return new MogakcoDTO.CreateSession("백엔드 모각코", start, end, "https://meet.example.com/x", capacity);
    }

    private static MogakcoDTO.Session only(List<MogakcoDTO.Session> sessions) {
        assertThat(sessions).hasSize(1);
        return sessions.get(0);
    }

    private Group saveGroup(Users owner) {
        Group group = groupRepository.save(Group.builder().name("모각코 " + owner.getUsername()).owner(owner).build());
        groupMemberRepository.save(GroupMember.builder().group(group).user(owner).isAdmin(true).build());
        return group;
    }

    private void loginAs(String username) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, null, List.of()));
    }

    private Users saveUser(String username) {
        return userRepository.save(Users.builder().username(username).password("hash").nickname(username)
                .email(username + "@example.com").emailVerified(true).build());
    }
}
