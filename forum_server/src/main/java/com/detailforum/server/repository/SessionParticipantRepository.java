package com.detailforum.server.repository;

import com.detailforum.server.entity.SessionParticipant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SessionParticipantRepository extends JpaRepository<SessionParticipant, Long> {

    long countBySession_Id(Long sessionId);

    boolean existsBySession_IdAndUser_Id(Long sessionId, Long userId);

    long deleteBySession_IdAndUser_Id(Long sessionId, Long userId);

    @Modifying
    @Query("delete from SessionParticipant p where p.session.id = :sessionId")
    void deleteAllInSession(@Param("sessionId") Long sessionId);
}
