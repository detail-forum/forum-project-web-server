package com.detailforum.server.service;

import com.detailforum.server.dto.auth.LoginResponseDTO;
import com.detailforum.server.entity.Users;
import com.detailforum.server.exception.ApplicationBadRequestException;
import com.detailforum.server.exception.ApplicationUnauthorizedException;
import com.detailforum.server.exception.UserAlreadyExistException;
import com.detailforum.server.repository.AuthRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * GitHub 로그인·가입·계정 연결.
 * 처음 GitHub로 들어온 사람은 바로 가입시키지 않고, 서명한 "가입 티켓"(10분)을 주어 아이디를 직접 고르게 한다.
 */
@Service
public class GitHubAuthService {

    /** 처음 가입하는 사람의 아이디는 주소(/users/아이디)에 들어가므로 영문·숫자·-·_ 만 */
    static final Pattern USERNAME = Pattern.compile("^[A-Za-z0-9_-]{3,30}$");
    /** GitHub 이메일을 쓸 수 없을 때 넣는 자리표시 주소의 끝 (email 칸은 비울 수 없고 유일해야 한다) */
    public static final String PLACEHOLDER_EMAIL_SUFFIX = "@users.noreply.github.com";
    private static final long TICKET_SECONDS = 600;

    public sealed interface Outcome permits LoggedIn, NeedsSignup, Linked {
    }

    public record LoggedIn(LoginResponseDTO tokens) implements Outcome {
    }

    public record NeedsSignup(String ticket) implements Outcome {
    }

    public record Linked() implements Outcome {
    }

    private final AuthRepository authRepository;
    private final AuthService authService;
    private final GitHubOAuth gitHub;
    private final CurrentUser currentUser;
    private final PasswordEncoder passwordEncoder;
    private final byte[] ticketKey;

    public GitHubAuthService(AuthRepository authRepository, AuthService authService, GitHubOAuth gitHub, CurrentUser currentUser,
                             PasswordEncoder passwordEncoder, @Value("${spring.jwt.secret}") String secret) {
        this.authRepository = authRepository;
        this.authService = authService;
        this.gitHub = gitHub;
        this.currentUser = currentUser;
        this.passwordEncoder = passwordEncoder;
        // JWT 서명 키와 섞이지 않게 용도를 붙여 따로 만든다.
        this.ticketKey = ("github-signup:" + secret).getBytes(StandardCharsets.UTF_8);
    }

    /** GitHub가 돌려준 code를 처리한다. link면 지금 로그인한 계정에 붙이고, 아니면 로그인 또는 가입 티켓 */
    @Transactional
    public Outcome callback(String code, boolean link) {
        GitHubOAuth.GitHubUser gh = gitHub.exchange(code);
        Users owner = authRepository.findByGithubIdAndIsDeletedFalse(gh.id()).orElse(null);

        if (link) {
            Users me = currentUser.require();
            if (owner != null && !owner.getId().equals(me.getId())) {
                throw new UserAlreadyExistException("이 GitHub 계정은 이미 다른 계정에 연결되어 있습니다.");
            }
            connect(me, gh);
            return new Linked();
        }

        if (owner == null) return new NeedsSignup(signTicket(gh));
        if (owner.isSuspended()) throw new ApplicationUnauthorizedException("정지된 계정입니다.");
        connect(owner, gh); // GitHub 아이디가 바뀌었으면 따라간다
        // 예전에 자리표시 주소로 가입했으면, 이제 받은 GitHub 이메일로 바꾼다.
        if (owner.getEmail().endsWith(PLACEHOLDER_EMAIL_SUFFIX) && emailAvailable(gh.email())) owner.setEmail(gh.email());
        return new LoggedIn(authService.issueTokens(owner));
    }

    /** 아이디 고르기 화면에서 보여 줄 GitHub 정보 */
    public GitHubOAuth.GitHubUser ticketInfo(String ticket) {
        return verifyTicket(ticket);
    }

    /** 이 이메일로 쓸 수 있는가 (다른 계정이 이미 쓰고 있으면 섞지 않는다) */
    public boolean emailAvailable(String email) {
        return email != null && !email.isBlank() && !authRepository.existsByEmail(email);
    }

    @Transactional
    public LoginResponseDTO signup(String ticket, String username, String nickname) {
        GitHubOAuth.GitHubUser gh = verifyTicket(ticket);
        String name = username == null ? "" : username.trim();
        String nick = nickname == null ? "" : nickname.trim();
        if (!USERNAME.matcher(name).matches()) {
            throw new ApplicationBadRequestException("아이디는 영문, 숫자, -, _ 로 3~30자여야 합니다.");
        }
        if (nick.isEmpty() || nick.length() > 15) {
            throw new ApplicationBadRequestException("닉네임은 1~15자여야 합니다.");
        }
        if (authRepository.findByGithubIdAndIsDeletedFalse(gh.id()).isPresent()) {
            throw new UserAlreadyExistException("이미 가입된 GitHub 계정입니다. GitHub로 로그인해 주세요.");
        }
        if (authRepository.existsByUsername(name)) throw new UserAlreadyExistException("이미 사용 중인 아이디입니다.");
        if (authRepository.existsByNickname(nick)) throw new UserAlreadyExistException("이미 사용 중인 닉네임입니다.");

        Users user = Users.builder()
                .username(name)
                .nickname(nick)
                // 비밀번호 로그인은 쓰지 않는다. 아무도 모르는 값을 넣어 둔다.
                .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                // GitHub에서 인증된 이메일을 쓴다. 없거나 이미 다른 계정이 쓰면 계정마다 다른 자리표시 주소를 넣는다.
                .email(emailAvailable(gh.email()) ? gh.email() : gh.id() + "+" + gh.login() + PLACEHOLDER_EMAIL_SUFFIX)
                .emailVerified(true)
                .githubId(gh.id())
                .githubLogin(gh.login())
                .githubLink(gh.htmlUrl())
                .build();
        try {
            authRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw new UserAlreadyExistException("이미 사용 중인 아이디 또는 닉네임입니다.");
        }
        return authService.issueTokens(user);
    }

    private static void connect(Users user, GitHubOAuth.GitHubUser gh) {
        user.setGithubId(gh.id());
        user.setGithubLogin(gh.login());
        if (user.getGithubLink() == null || user.getGithubLink().isBlank()) user.setGithubLink(gh.htmlUrl());
    }

    // ===== 가입 티켓: "githubId, login, htmlUrl, email, 만료초" 를 줄바꿈으로 이어 HMAC으로 서명한다 =====

    String signTicket(GitHubOAuth.GitHubUser gh) {
        String payload = String.join("\n", String.valueOf(gh.id()), gh.login(), gh.htmlUrl(),
                gh.email() == null ? "" : gh.email(), String.valueOf(Instant.now().getEpochSecond() + TICKET_SECONDS));
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        return b64.encodeToString(payload.getBytes(StandardCharsets.UTF_8)) + "." + b64.encodeToString(hmac(payload));
    }

    GitHubOAuth.GitHubUser verifyTicket(String ticket) {
        try {
            String[] parts = ticket.split("\\.");
            String payload = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
            if (parts.length != 2 || !MessageDigest.isEqual(hmac(payload), Base64.getUrlDecoder().decode(parts[1]))) {
                throw new IllegalArgumentException("서명 불일치");
            }
            String[] f = payload.split("\n", -1);
            if (Long.parseLong(f[4]) < Instant.now().getEpochSecond()) throw new IllegalArgumentException("만료");
            return new GitHubOAuth.GitHubUser(Long.parseLong(f[0]), f[1], f[2], f[3].isEmpty() ? null : f[3]);
        } catch (RuntimeException e) {
            // 403이면 프론트가 로그인 만료로 보고 홈으로 보내므로 400으로 답한다.
            throw new ApplicationBadRequestException("GitHub 가입 시간이 지났습니다. GitHub로 다시 시작해 주세요.");
        }
    }

    private byte[] hmac(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(ticketKey, "HmacSHA256"));
            return mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
