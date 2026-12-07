package com.detailforum.server.controller;

import com.detailforum.server.dto.ApiResponse;
import com.detailforum.server.dto.MogakcoDTO;
import com.detailforum.server.service.ActivityService;
import com.detailforum.server.service.SessionService;
import com.detailforum.server.service.TimelineService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** 모각코 일정(/sessions, /group/{groupId}/sessions)과 활동 기록(/activities) */
@RestController
@RequiredArgsConstructor
public class MogakcoController {

    private final SessionService sessionService;
    private final ActivityService activityService;
    private final TimelineService timelineService;

    /** 진행 중이거나 days일(1~30) 안에 시작하는 일정. 로그인하지 않아도 볼 수 있다. */
    @GetMapping("/sessions")
    public ResponseEntity<ApiResponse<List<MogakcoDTO.Session>>> openSessions(@RequestParam(defaultValue = "7") int days) {
        return ResponseEntity.ok(ApiResponse.ok(sessionService.listOpen(Math.max(1, Math.min(days, 30))), "일정 조회 성공"));
    }

    @GetMapping("/group/{groupId}/sessions")
    public ResponseEntity<ApiResponse<List<MogakcoDTO.Session>>> groupSessions(@PathVariable Long groupId) {
        return ResponseEntity.ok(ApiResponse.ok(sessionService.listOpenInGroup(groupId), "일정 조회 성공"));
    }

    @PostMapping("/group/{groupId}/sessions")
    public ResponseEntity<ApiResponse<Long>> createSession(@PathVariable Long groupId,
                                                           @Valid @RequestBody MogakcoDTO.CreateSession dto) {
        return ResponseEntity.ok(ApiResponse.ok(sessionService.create(groupId, dto), "일정을 만들었습니다."));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<ApiResponse<Void>> deleteSession(@PathVariable Long sessionId) {
        sessionService.delete(sessionId);
        return ResponseEntity.ok(ApiResponse.ok("일정을 지웠습니다."));
    }

    @PostMapping("/sessions/{sessionId}/participants")
    public ResponseEntity<ApiResponse<Void>> join(@PathVariable Long sessionId) {
        sessionService.join(sessionId);
        return ResponseEntity.ok(ApiResponse.ok("참여 신청했습니다."));
    }

    @DeleteMapping("/sessions/{sessionId}/participants")
    public ResponseEntity<ApiResponse<Void>> leave(@PathVariable Long sessionId) {
        sessionService.leave(sessionId);
        return ResponseEntity.ok(ApiResponse.ok("참여를 취소했습니다."));
    }

    @PostMapping("/activities")
    public ResponseEntity<ApiResponse<Long>> startActivity(@Valid @RequestBody MogakcoDTO.StartActivity dto) {
        return ResponseEntity.ok(ApiResponse.ok(activityService.start(dto), "활동을 시작했습니다."));
    }

    @PostMapping("/activities/{activityId}/complete")
    public ResponseEntity<ApiResponse<Void>> completeActivity(@PathVariable Long activityId,
                                                              @Valid @RequestBody(required = false) MogakcoDTO.CompleteActivity dto) {
        activityService.complete(activityId, dto);
        return ResponseEntity.ok(ApiResponse.ok("활동을 기록했습니다."));
    }

    @PatchMapping("/activities/{activityId}")
    public ResponseEntity<ApiResponse<Void>> updateActivity(@PathVariable Long activityId,
                                                            @Valid @RequestBody MogakcoDTO.UpdateActivity dto) {
        activityService.update(activityId, dto);
        return ResponseEntity.ok(ApiResponse.ok("활동을 고쳤습니다."));
    }

    @DeleteMapping("/activities/{activityId}")
    public ResponseEntity<ApiResponse<Void>> deleteActivity(@PathVariable Long activityId) {
        activityService.delete(activityId);
        return ResponseEntity.ok(ApiResponse.ok("활동을 지웠습니다."));
    }

    @GetMapping("/activities/me")
    public ResponseEntity<ApiResponse<MogakcoDTO.Me>> myActivity() {
        return ResponseEntity.ok(ApiResponse.ok(activityService.me(), "내 활동 조회 성공"));
    }

    /** 사용자 프로필의 모각코 기록. 로그인하지 않아도 볼 수 있다. */
    @GetMapping("/activities/users/{username}")
    public ResponseEntity<ApiResponse<MogakcoDTO.Profile>> userActivity(@PathVariable String username) {
        return ResponseEntity.ok(ApiResponse.ok(activityService.profile(username), "프로필 기록 조회 성공"));
    }

    /** 최근 90일 타임라인: 모각코 활동 + 글 + GitHub 공개 활동. 로그인하지 않아도 볼 수 있다. */
    @GetMapping("/activities/users/{username}/timeline")
    public ResponseEntity<ApiResponse<MogakcoDTO.Timeline>> timeline(@PathVariable String username) {
        return ResponseEntity.ok(ApiResponse.ok(timelineService.timeline(username), "타임라인 조회 성공"));
    }

    /** 최근에 끝난 활동 20개. 로그인하지 않아도 볼 수 있다. */
    @GetMapping("/activities/feed")
    public ResponseEntity<ApiResponse<List<MogakcoDTO.Activity>>> feed() {
        return ResponseEntity.ok(ApiResponse.ok(activityService.feed(), "활동 피드 조회 성공"));
    }
}
