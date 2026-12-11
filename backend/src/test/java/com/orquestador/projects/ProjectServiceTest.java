package com.orquestador.projects;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.chat.ChatService;
import com.orquestador.config.AppProperties;
import com.orquestador.crypto.TokenCipher;
import com.orquestador.crypto.TokenKeyMissingException;
import com.orquestador.projects.dto.ConnectProjectRequest;
import com.orquestador.projects.dto.ProjectResponse;
import com.orquestador.scans.ScanService;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserPrincipal;
import com.orquestador.users.UserStatus;
import java.time.Instant;
import java.util.Base64;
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
class ProjectServiceTest {

    private static final String TOKEN = "ghp_test_token_value_123456";

    @Mock
    private ProjectRepository projectRepository;

    @Mock
    private ScanService scanService;

    @Mock
    private ChatService chatService;

    @Mock
    private AuditService auditService;

    private TokenCipher cipher;
    private ProjectService service;

    @BeforeEach
    void setUp() {
        AppProperties properties = new AppProperties();
        byte[] raw = new byte[32];
        raw[0] = 9;
        properties.getCrypto().setTokenKey(Base64.getEncoder().encodeToString(raw));
        cipher = new TokenCipher(properties);
        service = new ProjectService(projectRepository, scanService, chatService, cipher, auditService);
    }

    @Test
    void storesTheTokenSealedAndLeavesItOutOfTheResponse() throws Exception {
        when(projectRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        ConnectProjectRequest request = new ConnectProjectRequest(
                "https://github.com/acme/widget.git",
                "feature/login",
                "  " + TOKEN + "  ");
        assertThat(request.toString()).doesNotContain(TOKEN);

        ProjectResponse response = service.connect(principal(Role.ADMIN), request, "127.0.0.1");

        ArgumentCaptor<Project> saved = ArgumentCaptor.forClass(Project.class);
        verify(projectRepository).save(saved.capture());
        Project project = saved.getValue();
        assertThat(cipher.open(project.getId(), project.getTokenIv(), project.getTokenCiphertext())).isEqualTo(TOKEN);
        assertThat(project.getTokenCiphertext()).doesNotContain(TOKEN);
        assertThat(project.getRepositoryUrl()).isEqualTo("https://github.com/acme/widget");
        assertThat(project.getBranch()).isEqualTo("feature/login");
        assertThat(response.tokenConfigured()).isTrue();
        assertThat(response.repositoryUrl()).isEqualTo("https://github.com/acme/widget");

        String json = new ObjectMapper().findAndRegisterModules().writeValueAsString(response);
        assertThat(json).doesNotContain(TOKEN);
        assertThat(json).contains("\"tokenConfigured\":true");
        assertThat(json).doesNotContain("\"token\"");
        verify(auditService).record(
                any(),
                org.mockito.ArgumentMatchers.eq(AuditActions.PROJECT_CREATED),
                org.mockito.ArgumentMatchers.eq("project"),
                org.mockito.ArgumentMatchers.eq(project.getId().toString()),
                org.mockito.ArgumentMatchers.eq("acme/widget"),
                org.mockito.ArgumentMatchers.eq("127.0.0.1"));
    }

    @Test
    void connectsAPublicRepositoryWithoutAToken() {
        when(projectRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        ProjectResponse response = service.connect(
                principal(Role.ADMIN),
                new ConnectProjectRequest("https://github.com/acme/widget", "main", "   "),
                "127.0.0.1");

        assertThat(response.tokenConfigured()).isFalse();
        ArgumentCaptor<Project> saved = ArgumentCaptor.forClass(Project.class);
        verify(projectRepository).save(saved.capture());
        assertThat(saved.getValue().hasToken()).isFalse();
    }

    @Test
    void rejectsATokenWhenTheServerHasNoKey() {
        service = new ProjectService(
                projectRepository, scanService, chatService, new TokenCipher(new AppProperties()), auditService);

        assertThatThrownBy(() -> service.connect(
                principal(Role.ADMIN),
                new ConnectProjectRequest("https://github.com/acme/widget", "main", TOKEN),
                "127.0.0.1"))
                .isInstanceOf(TokenKeyMissingException.class);
        verify(projectRepository, never()).save(any());
    }

    @Test
    void rejectsAnAddressThatIsNotGithub() {
        assertThatThrownBy(() -> service.connect(
                principal(Role.ADMIN),
                new ConnectProjectRequest("https://example.com/acme/widget", "main", null),
                "127.0.0.1"))
                .isInstanceOf(InvalidRepositoryException.class);
        verify(projectRepository, never()).save(any());
    }

    @Test
    void letsOnlyAnAdministratorConnectOrDelete() {
        assertThatThrownBy(() -> service.connect(
                principal(Role.MEMBER),
                new ConnectProjectRequest("https://github.com/acme/widget", "main", null),
                "127.0.0.1"))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.delete(principal(Role.READONLY), UUID.randomUUID(), "127.0.0.1"))
                .isInstanceOf(AccessDeniedException.class);
        verify(projectRepository, never()).save(any());
        verify(projectRepository, never()).deleteById(any());
    }

    @Test
    void deletesTheProjectAndItsScans() {
        UUID id = UUID.randomUUID();
        Project project = Project.create(
                id, "acme", "widget", "https://github.com/acme/widget", "main", null, null,
                UUID.randomUUID(), Instant.parse("2026-01-01T00:00:00Z"));
        when(projectRepository.findById(id)).thenReturn(Optional.of(project));

        service.delete(principal(Role.ADMIN), id, "127.0.0.1");

        verify(scanService).discardProject(id);
        verify(chatService).discardProject(id);
        verify(projectRepository).deleteById(id);
        verify(auditService).record(
                any(),
                org.mockito.ArgumentMatchers.eq(AuditActions.PROJECT_DELETED),
                org.mockito.ArgumentMatchers.eq("project"),
                org.mockito.ArgumentMatchers.eq(id.toString()),
                org.mockito.ArgumentMatchers.eq("acme/widget"),
                org.mockito.ArgumentMatchers.eq("127.0.0.1"));
    }

    @Test
    void listsNewestProjectsWithoutTheToken() {
        UUID id = UUID.randomUUID();
        Project project = Project.create(
                id, "acme", "widget", "https://github.com/acme/widget", "main",
                "iv", "ciphertext", UUID.randomUUID(), Instant.parse("2026-01-01T00:00:00Z"));
        when(projectRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(project));

        List<ProjectResponse> projects = service.list();

        assertThat(projects).hasSize(1);
        assertThat(projects.get(0).tokenConfigured()).isTrue();
        assertThat(projects.get(0).toString()).doesNotContain("ciphertext");
    }

    private static UserPrincipal principal(Role role) {
        User user = User.create(
                UUID.randomUUID(),
                "person@example.com",
                "Persona",
                null,
                role,
                UserStatus.ACTIVE,
                Instant.parse("2026-01-01T00:00:00Z"));
        return new UserPrincipal(user);
    }
}
