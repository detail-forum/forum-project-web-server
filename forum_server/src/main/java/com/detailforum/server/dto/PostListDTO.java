package com.detailforum.server.dto;


import lombok.Builder;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@Builder
public class PostListDTO {
    private long id;
    private String title;
    private String username;
    private int views;
    private LocalDateTime createDateTime;
    private LocalDateTime updateDateTime;
    private String profileImageUrl;
    private long likeCount;
    private long commentCount;  // 삭제되지 않은 댓글 수 (답글 포함)
    private List<String> tags;
    private Long groupId;
    private String groupName;
    private Boolean isPublic;  // 모임 외부 노출 여부
}
