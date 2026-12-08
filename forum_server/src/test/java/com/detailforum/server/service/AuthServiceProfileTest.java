package com.detailforum.server.service;

import com.detailforum.server.dto.UpdateProfileDTO;
import com.detailforum.server.entity.Users;
import com.detailforum.server.exception.UserAlreadyExistException;
import com.detailforum.server.global.TokenProvider;
import com.detailforum.server.repository.AuthRepository;
import com.detailforum.server.repository.RefreshTokenRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceProfileTest {

    @Mock
    private AuthRepository authRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private TokenProvider tokenProvider;
    @Mock
    private AuthenticationManager authenticationManager;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private EmailService emailService;

    private AuthService authService;
    private Users user;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                authRepository,
                passwordEncoder,
                tokenProvider,
                authenticationManager,
                refreshTokenRepository,
                emailService
        );
        user = Users.builder()
                .id(3L)
                .username("member")
                .password("hash")
                .nickname("nick")
                .email("member@example.com")
                .githubLink("https://github.com/member")
                .profileImageUrl("/uploads/old.jpg")
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("member", null, List.of()));
        lenient().when(authRepository.findByUsername("member")).thenReturn(Optional.of(user));
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void javascriptGithubLinkIsNotSaved() {
        UpdateProfileDTO dto = new UpdateProfileDTO();
        dto.setGithubLink("javascript:alert(1)");

        assertThatThrownBy(() -> authService.updateProfile(dto))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(user.getGithubLink()).isEqualTo("https://github.com/member");
        verify(authRepository, never()).save(user);
    }

    @Test
    void blankGithubLinkClearsTheStoredValue() {
        UpdateProfileDTO dto = new UpdateProfileDTO();
        dto.setGithubLink("  ");

        authService.updateProfile(dto);

        assertThat(user.getGithubLink()).isNull();
        verify(authRepository).save(user);
    }

    @Test
    void emailChangesOnlyAfterTheNewAddressIsVerified() {
        user.setEmailVerified(true);
        UpdateProfileDTO dto = new UpdateProfileDTO();
        dto.setEmail("new@example.com");

        assertThat(authService.updateProfile(dto)).isTrue();

        // 인증 전에는 기존 주소 그대로, 새 주소로 인증 메일만 나간다.
        assertThat(user.getEmail()).isEqualTo("member@example.com");
        String token = user.getEmailVerificationToken();
        verify(emailService).sendVerificationEmail("new@example.com", "member", token);

        when(authRepository.findByEmailVerificationToken(token)).thenReturn(Optional.of(user));
        authService.verifyEmail(token);
        assertThat(user.getEmail()).isEqualTo("new@example.com");
        assertThat(user.getPendingEmail()).isNull();
        assertThat(user.getEmailVerificationToken()).isNull();
    }

    @Test
    void emailTakenBeforeVerificationIsNotApplied() {
        user.setPendingEmail("late@example.com");
        user.setEmailVerificationToken("t");
        when(authRepository.findByEmailVerificationToken("t")).thenReturn(Optional.of(user));
        when(authRepository.existsByEmail("late@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.verifyEmail("t")).isInstanceOf(UserAlreadyExistException.class);
        assertThat(user.getEmail()).isEqualTo("member@example.com");
    }
}
