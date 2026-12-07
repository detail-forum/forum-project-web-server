package com.detailforum.server.repository;

import com.detailforum.server.entity.Activity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface ActivityRepository extends JpaRepository<Activity, Long> {

    Optional<Activity> findFirstByUser_IdAndCompletedAtIsNullOrderByStartedAtDesc(Long userId);

    List<Activity> findByUser_IdAndCompletedAtIsNotNullOrderByCompletedAtDesc(Long userId, Pageable pageable);

    List<Activity> findByUser_IdAndCompletedAtAfterOrderByCompletedAtDesc(Long userId, LocalDateTime since);

    @Query("select a.completedAt from Activity a where a.user.id = :userId and a.completedAt >= :since")
    List<LocalDateTime> findCompletedTimes(@Param("userId") Long userId, @Param("since") LocalDateTime since);

    @Query("select a from Activity a join fetch a.user left join fetch a.session s left join fetch s.group " +
            "where a.completedAt is not null order by a.completedAt desc")
    List<Activity> findRecentCompleted(Pageable pageable);

    /** 지워지는 일정과의 연결만 끊는다. 활동 기록은 사용자 것이라 남긴다. */
    // 이미 불러 둔 Activity가 지워진 일정을 계속 가리키지 않도록 영속성 컨텍스트를 비운다.
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Activity a set a.session = null where a.session.id = :sessionId")
    void detachSession(@Param("sessionId") Long sessionId);
}
