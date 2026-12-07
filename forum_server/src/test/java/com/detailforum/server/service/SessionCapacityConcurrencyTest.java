package com.detailforum.server.service;

import com.detailforum.server.entity.Group;
import com.detailforum.server.entity.GroupMember;
import com.detailforum.server.entity.GroupSession;
import com.detailforum.server.entity.Users;
import com.detailforum.server.repository.GroupMemberRepository;
import com.detailforum.server.repository.GroupRepository;
import com.detailforum.server.repository.GroupSessionRepository;
import com.detailforum.server.repository.SessionParticipantRepository;
import com.detailforum.server.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/** 트랜잭션을 실제로 커밋하며 동시에 신청해 본다 (그래서 @Transactional을 붙이지 않는다). */
@SpringBootTest
class SessionCapacityConcurrencyTest {

    @Autowired private SessionService sessionService;
    @Autowired private GroupSessionRepository sessionRepository;
    @Autowired private SessionParticipantRepository participantRepository;
    @Autowired private GroupRepository groupRepository;
    @Autowired private GroupMemberRepository groupMemberRepository;
    @Autowired private UserRepository userRepository;

    @Test
    void simultaneousJoinsNeverExceedCapacity() throws Exception {
        String prefix = "cc" + System.nanoTime() % 100000;
        Users owner = saveUser(prefix + "o");
        Group group = groupRepository.save(Group.builder().name("동시성 모임").owner(owner).build());
        groupMemberRepository.save(GroupMember.builder().group(group).user(owner).isAdmin(true).build());
        GroupSession session = sessionRepository.save(GroupSession.builder()
                .group(group).title("정원 1명").createdBy(owner).capacity(1)
                .startAt(SessionService.now().minusMinutes(5)).endAt(SessionService.now().plusHours(1))
                .build());

        int users = 5;
        List<String> names = new ArrayList<>();
        for (int i = 0; i < users; i++) names.add(saveUser(prefix + "u" + i).getUsername());

        ExecutorService pool = Executors.newFixedThreadPool(users);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Boolean>> results = new ArrayList<>();
        for (String name : names) {
            results.add(pool.submit(() -> {
                SecurityContextHolder.getContext().setAuthentication(
                        new UsernamePasswordAuthenticationToken(name, null, List.of()));
                start.await();
                try {
                    sessionService.join(session.getId());
                    return true;
                } catch (RuntimeException rejected) {
                    return false;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            }));
        }
        start.countDown();
        int joined = 0;
        for (Future<Boolean> r : results) if (r.get(30, TimeUnit.SECONDS)) joined++;
        pool.shutdown();

        assertThat(joined).isEqualTo(1);
        assertThat(participantRepository.countBySession_Id(session.getId())).isEqualTo(1);
    }

    private Users saveUser(String username) {
        return userRepository.save(Users.builder().username(username).password("hash").nickname(username)
                .email(username + "@example.com").emailVerified(true).build());
    }
}
