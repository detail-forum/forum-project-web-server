package com.detailforum.server.service;

import com.detailforum.server.dto.MogakcoDTO;
import com.detailforum.server.entity.Group;
import com.detailforum.server.entity.GroupMember;
import com.detailforum.server.entity.GroupSession;
import com.detailforum.server.entity.SessionParticipant;
import com.detailforum.server.entity.Users;
import com.detailforum.server.exception.ApplicationBadRequestException;
import com.detailforum.server.exception.ApplicationUnauthorizedException;
import com.detailforum.server.exception.ResourceNotFoundException;
import com.detailforum.server.repository.ActivityRepository;
import com.detailforum.server.repository.GroupMemberRepository;
import com.detailforum.server.repository.GroupRepository;
import com.detailforum.server.repository.GroupSessionRepository;
import com.detailforum.server.repository.SessionParticipantRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

/** 모각코 일정: 모임 관리자가 열고(연 사람은 자동 참여), 누구나 참여 신청한다 (신청하면 모임에도 가입된다). */
@Service
@RequiredArgsConstructor
public class SessionService {

    /** 일정 시각은 사용자가 한국 시간으로 입력한다. 서버(컨테이너)의 기본 시간대와 무관하게 비교한다. */
    static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final int MAX_HOURS = 12;

    private final GroupSessionRepository sessionRepository;
    private final SessionParticipantRepository participantRepository;
    private final GroupRepository groupRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final ActivityRepository activityRepository;
    private final GroupAccess access;
    private final CurrentUser currentUser;

    static LocalDateTime now() {
        return LocalDateTime.now(SEOUL);
    }

    @Transactional
    public Long create(Long groupId, MogakcoDTO.CreateSession dto) {
        Users user = currentUser.require();
        Group group = groupRepository.findByIdAndIsDeletedFalse(groupId)
                .orElseThrow(() -> new ResourceNotFoundException("모임을 찾을 수 없습니다."));
        if (!access.isAdmin(group, user)) {
            throw new ApplicationUnauthorizedException("모임 관리자만 일정을 만들 수 있습니다.");
        }
        if (!dto.endAt().isAfter(dto.startAt())) {
            throw new ApplicationBadRequestException("끝나는 시각은 시작 시각보다 뒤여야 합니다.");
        }
        if (dto.endAt().isAfter(dto.startAt().plusHours(MAX_HOURS))) {
            throw new ApplicationBadRequestException("일정은 " + MAX_HOURS + "시간을 넘을 수 없습니다.");
        }
        if (!dto.endAt().isAfter(now())) {
            throw new ApplicationBadRequestException("이미 끝난 시각으로는 일정을 만들 수 없습니다.");
        }
        GroupSession session = sessionRepository.save(GroupSession.builder()
                .group(group)
                .title(dto.title().trim())
                .startAt(dto.startAt())
                .endAt(dto.endAt())
                .place(dto.place() == null || dto.place().isBlank() ? null : dto.place().trim())
                .capacity(dto.capacity())
                .createdBy(user)
                .build());
        // 연 사람은 자기 일정에 자동으로 참여한다 (바로 그 일정에서 활동을 기록할 수 있게).
        participantRepository.save(SessionParticipant.builder().session(session).user(user).build());
        return session.getId();
    }

    /** 메인 화면: 진행 중이거나 days일 안에 시작하는 일정 */
    @Transactional(readOnly = true)
    public List<MogakcoDTO.Session> listOpen(int days) {
        LocalDateTime now = now();
        Users me = currentUser.find().orElse(null);
        return sessionRepository.findOpen(now, now.plusDays(days), PageRequest.of(0, 30)).stream()
                .map(s -> toDto(s, me, now))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MogakcoDTO.Session> listOpenInGroup(Long groupId) {
        LocalDateTime now = now();
        Users me = currentUser.find().orElse(null);
        return sessionRepository.findOpenInGroup(groupId, now).stream().map(s -> toDto(s, me, now)).toList();
    }

    @Transactional
    public void join(Long sessionId) {
        Users user = currentUser.require();
        // 같은 일정에 대한 신청을 한 줄로 세운다. 그래야 정원 세기와 중복 검사가 동시에 통과하지 않는다.
        GroupSession session = sessionRepository.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("일정을 찾을 수 없습니다."));
        if (!session.getEndAt().isAfter(now())) {
            throw new ApplicationBadRequestException("이미 끝난 일정입니다.");
        }
        if (participantRepository.existsBySession_IdAndUser_Id(sessionId, user.getId())) {
            throw new ApplicationBadRequestException("이미 참여 신청한 일정입니다.");
        }
        if (session.getCapacity() != null && participantRepository.countBySession_Id(sessionId) >= session.getCapacity()) {
            throw new ApplicationBadRequestException("정원이 찼습니다.");
        }
        Group group = session.getGroup();
        if (!access.of(group, user).member()) {
            groupMemberRepository.save(GroupMember.builder().group(group).user(user).isAdmin(false).build());
        }
        participantRepository.save(SessionParticipant.builder().session(session).user(user).build());
    }

    @Transactional
    public void leave(Long sessionId) {
        Users user = currentUser.require();
        findSession(sessionId);
        participantRepository.deleteBySession_IdAndUser_Id(sessionId, user.getId());
    }

    @Transactional
    public void delete(Long sessionId) {
        Users user = currentUser.require();
        GroupSession session = findSession(sessionId);
        if (!access.isAdmin(session.getGroup(), user)) {
            throw new ApplicationUnauthorizedException("모임 관리자만 일정을 지울 수 있습니다.");
        }
        activityRepository.detachSession(sessionId);
        participantRepository.deleteAllInSession(sessionId);
        sessionRepository.deleteById(sessionId);
    }

    /** 활동을 일정에 연결할 때 쓴다: 참여 신청했고 아직 끝나지 않은 일정이어야 한다 */
    GroupSession requireJoinedOpenSession(Long sessionId, Users user) {
        GroupSession session = findSession(sessionId);
        if (!participantRepository.existsBySession_IdAndUser_Id(sessionId, user.getId())) {
            throw new ApplicationBadRequestException("참여 신청한 일정에만 활동을 기록할 수 있습니다.");
        }
        if (!session.getEndAt().isAfter(now())) {
            throw new ApplicationBadRequestException("이미 끝난 일정입니다.");
        }
        return session;
    }

    private GroupSession findSession(Long sessionId) {
        return sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("일정을 찾을 수 없습니다."));
    }

    private MogakcoDTO.Session toDto(GroupSession s, Users me, LocalDateTime now) {
        boolean joined = me != null && participantRepository.existsBySession_IdAndUser_Id(s.getId(), me.getId());
        return new MogakcoDTO.Session(
                s.getId(), s.getGroup().getId(), s.getGroup().getName(), s.getTitle(),
                s.getStartAt(), s.getEndAt(), s.getPlace(), s.getCapacity(),
                participantRepository.countBySession_Id(s.getId()), joined,
                !s.getStartAt().isAfter(now) && s.getEndAt().isAfter(now));
    }
}
