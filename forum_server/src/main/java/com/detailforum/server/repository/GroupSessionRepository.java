package com.detailforum.server.repository;

import com.detailforum.server.entity.GroupSession;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface GroupSessionRepository extends JpaRepository<GroupSession, Long> {

    /** 아직 끝나지 않았고 until 전에 시작하는 일정 (진행 중 + 다가오는), 시작 순 */
    @Query("select s from GroupSession s join fetch s.group g " +
            "where s.endAt > :now and s.startAt < :until and g.isDeleted = false order by s.startAt")
    List<GroupSession> findOpen(@Param("now") LocalDateTime now, @Param("until") LocalDateTime until, Pageable pageable);

    @Query("select s from GroupSession s join fetch s.group " +
            "where s.group.id = :groupId and s.endAt > :now order by s.startAt")
    List<GroupSession> findOpenInGroup(@Param("groupId") Long groupId, @Param("now") LocalDateTime now);

    /** 참여 신청을 순서대로 처리하려고 일정 행을 잠근다 (정원 세기와 중복 신청 검사가 겹치지 않게) */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from GroupSession s join fetch s.group where s.id = :id")
    Optional<GroupSession> findByIdForUpdate(@Param("id") Long id);
}
