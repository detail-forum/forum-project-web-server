package com.detailforum.server.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** 모각코 일정과 활동 기록 요청·응답 */
public final class MogakcoDTO {

    private MogakcoDTO() {
    }

    public record CreateSession(
            @NotBlank @Size(max = 100) String title,
            @NotNull LocalDateTime startAt,
            @NotNull LocalDateTime endAt,
            @Size(max = 500) String place,
            @Min(1) Integer capacity) {
    }

    /** ongoing: 지금 진행 중, joined: 내가 참여 신청함 */
    public record Session(
            Long id, Long groupId, String groupName, String title,
            LocalDateTime startAt, LocalDateTime endAt, String place, Integer capacity,
            long participantCount, boolean joined, boolean ongoing) {
    }

    public record StartActivity(@NotBlank @Size(max = 200) String goal, Long sessionId) {
    }

    public record CompleteActivity(@Size(max = 500) String result) {
    }

    /** 글만 고친다. 시각은 바꿀 수 없다 (잔디를 나중에 조작하지 못하게). result는 끝난 활동에만 쓴다. */
    public record UpdateActivity(@NotBlank @Size(max = 200) String goal, @Size(max = 500) String result) {
    }

    public record Activity(
            Long id, String username, String nickname, String goal, String result,
            LocalDateTime startedAt, LocalDateTime completedAt,
            Long sessionId, String sessionTitle, Long groupId, String groupName) {
    }

    public record Day(LocalDate date, int count) {
    }

    /** current: 진행 중인 활동(없으면 null), days: 최근 기록(잔디), streak: 오늘(또는 어제)까지 연속 일수 */
    public record Me(Activity current, List<Day> days, int streak) {
    }

    /** 타임라인 한 줄. type: ACTIVITY(끝낸 모각코 활동) | POST(쓴 글) | GITHUB(공개 활동). url은 앱 경로 또는 GitHub 주소 */
    public record TimelineItem(String type, LocalDateTime at, String title, String detail, String url, String groupName) {
    }

    /** gitHubLogin: 프로필의 GitHub 주소에서 꺼낸 아이디(없으면 null), gitHubOk: GitHub에서 가져오는 데 성공했는지 */
    public record Timeline(String gitHubLogin, boolean gitHubOk, int days, List<TimelineItem> items) {
    }

    /** 다른 사람이 보는 프로필의 기록: 잔디, 연속 일수, 최근에 끝낸 활동 */
    public record Profile(List<Day> days, int streak, List<Activity> recent) {
    }
}
