package com.orquestador.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.chat.dto.PostChatRequest;
import com.orquestador.projects.ProjectNotFoundException;
import com.orquestador.projects.ProjectRepository;
import com.orquestador.scans.Scan;
import com.orquestador.scans.ScanRepository;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserPrincipal;
import com.orquestador.users.UserStatus;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

@ExtendWith(MockitoExtension.class)
class ChatServiceTest {

    @Mock
    private ProjectRepository projectRepository;

    @Mock
    private ScanRepository scanRepository;

    @Mock
    private ChatRepository chatRepository;

    @Mock
    private AuditService auditService;

    private final RecordingClient client = new RecordingClient();
    private ChatService service;
    private final UUID projectId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new ChatService(projectRepository, scanRepository, chatRepository, client, auditService);
    }

    @Test
    void keepsOnlyCitationsThatBelongToTheScanAndUseLineOne() {
        when(projectRepository.existsById(projectId)).thenReturn(true);
        when(scanRepository.findFirstByProjectIdOrderByStartedAtDesc(projectId)).thenReturn(Optional.of(completed()));
        when(chatRepository.findByProjectIdOrderByCreatedAtAsc(projectId)).thenReturn(List.of());
        when(chatRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        client.reply = new LlmReply(
                "respuesta",
                List.of(new Citation("src/App.java", 1), new Citation("secret.env", 4), new Citation("src/App.java", 8)));

        service.post(principal(Role.MEMBER), projectId, new PostChatRequest(AgentRole.ANALYST, "¿Qué hace App?"), "127.0.0.1");

        ArgumentCaptor<ChatMessage> saved = ArgumentCaptor.forClass(ChatMessage.class);
        verify(chatRepository, org.mockito.Mockito.times(2)).save(saved.capture());
        ChatMessage assistant = saved.getAllValues().get(1);
        assertThat(assistant.getRole()).isEqualTo(ChatRole.ASSISTANT);
        assertThat(assistant.getCitations()).extracting(Citation::getPath).containsExactly("src/App.java");
        assertThat(assistant.getCitations()).extracting(Citation::getLine).containsExactly(1);
        assertThat(assistant.getCreatedAt()).isAfter(saved.getAllValues().get(0).getCreatedAt());
        assertThat(client.last.paths()).containsExactly("src/App.java");
        verify(auditService).record(
                any(),
                org.mockito.ArgumentMatchers.eq(AuditActions.CHAT_MESSAGE),
                org.mockito.ArgumentMatchers.eq("chat"),
                org.mockito.ArgumentMatchers.eq(projectId.toString()),
                org.mockito.ArgumentMatchers.eq("agent=ANALYST"),
                org.mockito.ArgumentMatchers.eq("127.0.0.1"));
    }

    @Test
    void refusesAQuestionWhileTheScanIsStillRunning() {
        when(projectRepository.existsById(projectId)).thenReturn(true);
        when(scanRepository.findFirstByProjectIdOrderByStartedAtDesc(projectId))
                .thenReturn(Optional.of(Scan.start(UUID.randomUUID(), projectId, UUID.randomUUID(), Instant.parse("2026-01-01T00:00:00Z"))));

        assertThatThrownBy(() -> service.post(
                principal(Role.ADMIN), projectId, new PostChatRequest(AgentRole.QA, "¿Hay pruebas?"), null))
                .isInstanceOf(ChatNotReadyException.class);
        verify(chatRepository, never()).save(any());
    }

    @Test
    void readonlyCannotPost() {
        assertThatThrownBy(() -> service.post(
                principal(Role.READONLY), projectId, new PostChatRequest(AgentRole.DEVELOPER, "cambia esto"), null))
                .isInstanceOf(AccessDeniedException.class);
        verify(chatRepository, never()).save(any());
    }

    @Test
    void missingProjectIsNotFound() {
        when(projectRepository.existsById(projectId)).thenReturn(false);

        assertThatThrownBy(() -> service.list(projectId)).isInstanceOf(ProjectNotFoundException.class);
    }

    @Test
    void discardDeletesTheProjectHistory() {
        service.discardProject(projectId);

        verify(chatRepository).deleteByProjectId(projectId);
    }

    private Scan completed() {
        Scan scan = Scan.start(UUID.randomUUID(), projectId, UUID.randomUUID(), Instant.parse("2026-01-01T00:00:00Z"));
        scan.complete(1, 0, List.of("src/App.java"), Instant.parse("2026-01-01T00:01:00Z"));
        return scan;
    }

    private static UserPrincipal principal(Role role) {
        User user = User.create(
                UUID.randomUUID(),
                role.name().toLowerCase() + "@example.com",
                "Ana",
                "hash",
                role,
                UserStatus.ACTIVE,
                Instant.now());
        return new UserPrincipal(user);
    }

    private static final class RecordingClient implements LlmClient {

        private LlmRequest last;
        private LlmReply reply = new LlmReply("respuesta", List.of());

        @Override
        public LlmReply complete(LlmRequest request) {
            last = request;
            return reply;
        }
    }
}
