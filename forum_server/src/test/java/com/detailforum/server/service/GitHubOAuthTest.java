package com.detailforum.server.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class GitHubOAuthTest {

    private static String pick(String json) throws Exception {
        return GitHubOAuth.pickEmail(new ObjectMapper().readTree(json));
    }

    @Test
    void picksVerifiedPrimaryEmailAndSkipsNoreply() throws Exception {
        assertThat(pick("""
                [{"email":"1+me@users.noreply.github.com","verified":true,"primary":false},
                 {"email":"old@example.com","verified":true,"primary":false},
                 {"email":"me@example.com","verified":true,"primary":true}]""")).isEqualTo("me@example.com");
        // 대표 이메일이 인증되지 않았으면 인증된 다른 이메일
        assertThat(pick("""
                [{"email":"unverified@example.com","verified":false,"primary":true},
                 {"email":"ok@example.com","verified":true,"primary":false}]""")).isEqualTo("ok@example.com");
        assertThat(pick("""
                [{"email":"1+me@users.noreply.github.com","verified":true,"primary":true}]""")).isNull();
        assertThat(pick("[]")).isNull();
    }
}
