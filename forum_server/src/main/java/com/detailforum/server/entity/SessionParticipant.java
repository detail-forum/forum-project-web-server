package com.detailforum.server.entity;

import jakarta.persistence.*;
import lombok.*;

/** 모각코 일정 참여 신청 */
@Entity
@Table(name = "session_participants",
        uniqueConstraints = @UniqueConstraint(name = "uk_session_participant", columnNames = {"session_id", "user_id"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SessionParticipant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "session_id", nullable = false)
    private GroupSession session;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private Users user;
}
