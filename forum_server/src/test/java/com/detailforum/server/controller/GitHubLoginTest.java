package com.detailforum.server.controller;

import com.detailforum.server.entity.Users;
import com.detailforum.server.global.TokenProvider;
import com.detailforum.server.repository.UserRepository;
import com.detailforum.server.service.GitHubOAuth;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** GitHub 대신 가짜(GitHubOAuth)를 넣고 로그인·가입·연결 흐름을 HTTP로 확인한다. */
@SpringBootTest
@AutoConfigureMockMvc
class GitHubLoginTest {

    private static final String FRONT = "http://localhost:3000";

    @Autowired private MockMvc mvc;
    @Autowired private UserRepository userRepository;
    @Autowired private TokenProvider tokenProvider;
    @MockitoBean private GitHubOAuth gitHub;

    @BeforeEach
    void enableGitHub() {
        when(gitHub.enabled()).thenReturn(true);
        when(gitHub.authorizeUrl(anyString())).thenAnswer(i -> "https://github.com/login/oauth/authorize?state=" + i.getArgument(0));
    }

    @Test
    void startSendsToGitHubWithStateCookie() throws Exception {
        MvcResult res = mvc.perform(get("/auth/github/start")).andReturn();
        assertThat(res.getResponse().getStatus()).isEqualTo(302);
        Cookie state = res.getResponse().getCookie("gh_state");
        assertThat(state.getValue()).startsWith("login:");
        assertThat(state.isHttpOnly()).isTrue();
        assertThat(res.getResponse().getRedirectedUrl()).endsWith("state=" + state.getValue().substring(6));

        when(gitHub.enabled()).thenReturn(false);
        assertThat(mvc.perform(get("/auth/github/start")).andReturn().getResponse().getRedirectedUrl())
                .isEqualTo(FRONT + "/signup/github?error=disabled");
    }

    @Test
    void forgedStateIsRejectedWithoutCallingGitHub() throws Exception {
        String to = callback("login:real", "forged").getResponse().getRedirectedUrl();
        assertThat(to).isEqualTo(FRONT + "/signup/github?error=state");
        String noCookie = mvc.perform(get("/auth/github/callback").param("code", "c").param("state", "x"))
                .andReturn().getResponse().getRedirectedUrl();
        assertThat(noCookie).isEqualTo(FRONT + "/signup/github?error=state");
        verify(gitHub, never()).exchange(anyString());
    }

    @Test
    void firstTimeChoosesUsernameThenLogsInDirectly() throws Exception {
        when(gitHub.exchange("code1")).thenReturn(new GitHubOAuth.GitHubUser(9001, "octo-first", "https://github.com/octo-first", "octo-first@real.example"));

        MvcResult first = callback("login:s1", "s1", "code1");
        assertThat(first.getResponse().getRedirectedUrl()).isEqualTo(FRONT + "/signup/github");
        Cookie ticket = first.getResponse().getCookie("gh_signup");
        assertThat(first.getResponse().getCookie("accessToken")).isNull();

        String info = mvc.perform(get("/auth/github/signup-info").cookie(ticket)).andReturn().getResponse().getContentAsString();
        assertThat(info).contains("octo-first");

        // 주소에 들어가는 아이디라 영문·숫자·-·_ 만
        assertThat(signup(ticket, "bad id!", "닉").getResponse().getStatus()).isEqualTo(400);

        MvcResult done = signup(ticket, "octo_first", "옥토");
        assertThat(done.getResponse().getStatus()).isEqualTo(200);
        assertThat(done.getResponse().getCookie("accessToken").getValue()).isNotEmpty();
        Users saved = userRepository.findByUsername("octo_first").orElseThrow();
        assertThat(saved.getGithubId()).isEqualTo(9001L);
        assertThat(saved.getGithubLogin()).isEqualTo("octo-first");
        assertThat(saved.isEmailVerified()).isTrue();
        // GitHub에서 인증된 이메일을 그대로 쓴다.
        assertThat(saved.getEmail()).isEqualTo("octo-first@real.example");

        // 같은 티켓으로 또 가입할 수 없다.
        assertThat(signup(ticket, "octo_second", "옥토2").getResponse().getStatus()).isEqualTo(400);

        // 다음부터는 아이디 고르기 없이 바로 로그인된다.
        MvcResult again = callback("login:s2", "s2", "code1");
        assertThat(again.getResponse().getRedirectedUrl()).isEqualTo(FRONT + "/?github=login");
        assertThat(again.getResponse().getCookie("accessToken").getValue()).isNotEmpty();
    }

    @Test
    void forgedTicketIsRejected() throws Exception {
        String payload = java.util.Base64.getUrlEncoder().withoutPadding()
                .encodeToString("1\nsomeone\nhttps://github.com/someone\n\n9999999999".getBytes());
        Cookie forged = new Cookie("gh_signup", payload + ".AAAA");
        assertThat(mvc.perform(get("/auth/github/signup-info").cookie(forged)).andReturn().getResponse().getStatus()).isEqualTo(400);
        assertThat(signup(forged, "forger", "위조").getResponse().getStatus()).isEqualTo(400);
        assertThat(userRepository.findByUsername("forger")).isEmpty();
    }

    @Test
    void linkAttachesGitHubToTheLoggedInAccountOnlyOnce() throws Exception {
        Users me = saveUser("linkme", false);
        Users other = saveUser("linkother", false);
        when(gitHub.exchange("code2")).thenReturn(new GitHubOAuth.GitHubUser(9002, "octo-link", "https://github.com/octo-link", null));

        String linked = callback("link:l1", "l1", "code2", me).getResponse().getRedirectedUrl();
        assertThat(linked).isEqualTo(FRONT + "/settings?github=linked");
        assertThat(userRepository.findByUsername("linkme").orElseThrow().getGithubLogin()).isEqualTo("octo-link");

        // 이미 다른 계정에 붙은 GitHub는 붙일 수 없다.
        String taken = callback("link:l2", "l2", "code2", other).getResponse().getRedirectedUrl();
        assertThat(taken).isEqualTo(FRONT + "/settings?error=taken");
        assertThat(userRepository.findByUsername("linkother").orElseThrow().getGithubId()).isNull();

        // 로그인이 풀린 채로 연결하려 하면 거부한다.
        assertThat(callback("link:l3", "l3", "code2").getResponse().getRedirectedUrl()).isEqualTo(FRONT + "/settings?error=login");
    }

    @Test
    void suspendedAccountCannotLogInWithGitHub() throws Exception {
        Users banned = saveUser("ghbanned", true);
        banned.setGithubId(9003L);
        userRepository.save(banned);
        when(gitHub.exchange("code3")).thenReturn(new GitHubOAuth.GitHubUser(9003, "octo-banned", "https://github.com/octo-banned", null));

        MvcResult res = callback("login:b1", "b1", "code3");
        assertThat(res.getResponse().getRedirectedUrl()).isEqualTo(FRONT + "/signup/github?error=suspended");
        assertThat(res.getResponse().getCookie("accessToken")).isNull();
    }

    @Test
    void takenEmailFallsBackToPlaceholderAndIsUpgradedLater() throws Exception {
        saveUser("emailowner", false); // emailowner@example.com 을 이미 쓰는 다른 계정
        when(gitHub.exchange("code4")).thenReturn(new GitHubOAuth.GitHubUser(9004, "octo-mail", "https://github.com/octo-mail", "emailowner@example.com"));

        Cookie ticket = callback("login:e1", "e1", "code4").getResponse().getCookie("gh_signup");
        String info = mvc.perform(get("/auth/github/signup-info").cookie(ticket)).andReturn().getResponse().getContentAsString();
        assertThat(info).contains("\"emailTaken\":true");
        assertThat(signup(ticket, "octo_mail", "메일").getResponse().getStatus()).isEqualTo(200);
        assertThat(userRepository.findByUsername("octo_mail").orElseThrow().getEmail()).isEqualTo("9004+octo-mail@users.noreply.github.com");

        // 나중에 GitHub 이메일이 쓸 수 있는 주소가 되면, 다음 로그인 때 자리표시 주소를 바꾼다.
        when(gitHub.exchange("code5")).thenReturn(new GitHubOAuth.GitHubUser(9004, "octo-mail", "https://github.com/octo-mail", "octo-mail@real.example"));
        assertThat(callback("login:e2", "e2", "code5").getResponse().getRedirectedUrl()).isEqualTo(FRONT + "/?github=login");
        assertThat(userRepository.findByUsername("octo_mail").orElseThrow().getEmail()).isEqualTo("octo-mail@real.example");
    }

    private MvcResult callback(String savedState, String state) throws Exception {
        return callback(savedState, state, "code", null);
    }

    private MvcResult callback(String savedState, String state, String code) throws Exception {
        return callback(savedState, state, code, null);
    }

    private MvcResult callback(String savedState, String state, String code, Users loggedIn) throws Exception {
        var req = get("/auth/github/callback").param("code", code).param("state", state)
                .cookie(new Cookie("gh_state", savedState));
        if (loggedIn != null) req.cookie(new Cookie("accessToken", tokenProvider.createAccessToken(loggedIn.getUsername())));
        return mvc.perform(req).andReturn();
    }

    private MvcResult signup(Cookie ticket, String username, String nickname) throws Exception {
        return mvc.perform(post("/auth/github/signup").cookie(ticket).contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"" + username + "\",\"nickname\":\"" + nickname + "\"}")).andReturn();
    }

    private Users saveUser(String username, boolean suspended) {
        Users user = Users.builder().username(username).password("hash").nickname(username)
                .email(username + "@example.com").emailVerified(true).build();
        user.setSuspended(suspended);
        return userRepository.save(user);
    }
}
