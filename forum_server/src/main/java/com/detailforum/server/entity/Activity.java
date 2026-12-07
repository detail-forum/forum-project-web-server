package com.detailforum.server.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** 활동 기록: 시작할 때 목표를 적고, 끝낼 때 결과를 적는다. session이 없으면 혼자 한 활동이다. */
@Entity
@Table(name = "activities", indexes = {
        @Index(name = "idx_activities_user_completed", columnList = "user_id, completed_at"),
        @Index(name = "idx_activities_completed", columnList = "completed_at")})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Activity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private Users user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "session_id")
    private GroupSession session;

    @Column(nullable = false, length = 200)
    private String goal;

    @Column(length = 500)
    private String result;

    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt;

    /** null이면 진행 중 */
    @Column(name = "completed_at")
    private LocalDateTime completedAt;
}
