package com.detailforum.server.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** 모임의 모각코 일정. 시각은 한국 시간(벽시계 기준)으로 저장한다. */
@Entity
@Table(name = "group_sessions", indexes = @Index(name = "idx_group_sessions_end_at", columnList = "end_at"))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupSession {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "group_id", nullable = false)
    private Group group;

    @Column(nullable = false, length = 100)
    private String title;

    @Column(name = "start_at", nullable = false)
    private LocalDateTime startAt;

    @Column(name = "end_at", nullable = false)
    private LocalDateTime endAt;

    /** 온라인 링크 또는 장소 */
    @Column(length = 500)
    private String place;

    /** null이면 인원 제한 없음 */
    private Integer capacity;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by", nullable = false)
    private Users createdBy;
}
