package com.orquestador.scans;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.config.AppProperties;
import com.orquestador.crypto.TokenCipher;
import com.orquestador.crypto.TokenKeyMissingException;
import com.orquestador.projects.Project;
import com.orquestador.projects.ProjectRepository;
import com.orquestador.scans.dto.ScanResponse;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserPrincipal;
import com.orquestador.users.UserStatus;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

@ExtendWith(MockitoExtension.class)
class ScanServiceTest {

    private static final String TOKEN = "ghp_test_token_value_123456";

    @Mock
    private ProjectRepository projectRepository;

    @Mock
    private ScanRepository scanRepository;

    @Mock
    private AuditService auditService;

    private TokenCipher cipher;
    private final ConcurrentHashMap<UUID, Scan> stored = new ConcurrentHashMap<>();

    @BeforeEach
    void setUp() {
        AppProperties properties = new AppProperties();
        byte[] raw = new byte[32];
        raw[0] = 4;
        properties.getCrypto().setTokenKey(Base64.getEncoder().encodeToString(raw));
        cipher = new TokenCipher(properties);
        stored.clear();
    }

    @Test
    void clonesReadsAllowedPathsAndDeletesTheTemporaryDirectory() throws IOException {
        Project project = projectWithToken();
        when(projectRepository.findById(project.getId())).thenReturn(Optional.of(project));
        rememberSaves();
        RecordingCloner cloner = new RecordingCloner();
        ScanService service = service(cipher, Runnable::run, cloner);

        ScanResponse accepted = service.start(principal(Role.ADMIN), project.getId(), "127.0.0.1");

        Scan finished = stored.get(accepted.id());
        assertThat(accepted.status()).isEqualTo("RUNNING");
        assertThat(finished.getStatus()).isEqualTo(ScanStatus.COMPLETED);
        assertThat(finished.getPercent()).isEqualTo(100);
        assertThat(finished.getPaths()).containsExactly("src/App.java");
        assertThat(finished.getFilesSkipped()).isEqualTo(4);
        assertThat(finished.getPaths()).noneMatch(path -> path.contains(".env") || path.endsWith(".key") || path.contains("node_modules"));
        assertThat(cloner.token).isEqualTo(TOKEN);
        assertThat(cloner.repositoryUrl).isEqualTo("https://github.com/acme/widget");
        assertThat(cloner.branch).isEqualTo("main");
        assertThat(cloner.directory).isNotNull();
        assertThat(Files.notExists(cloner.directory)).isTrue();
        ArgumentCaptor<String> details = ArgumentCaptor.forClass(String.class);
        verify(auditService, org.mockito.Mockito.atLeastOnce()).record(any(), any(), any(), any(), details.capture(), nullable(String.class));
        assertThat(details.getAllValues()).noneMatch(detail -> detail != null && detail.contains(TOKEN));
        verify(auditService).record(any(), eq(AuditActions.SCAN_COMPLETED), eq("scan"), any(), eq("files=1"), nullable(String.class));
    }

    @Test
    void deletesTheTemporaryDirectoryWhenTheCloneFails() {
        Project project = projectWithToken();
        when(projectRepository.findById(project.getId())).thenReturn(Optional.of(project));
        rememberSaves();
        RecordingCloner cloner = new RecordingCloner();
        cloner.error = new CloneFailedException("authentication_failed");
        ScanService service = service(cipher, Runnable::run, cloner);

        service.start(principal(Role.ADMIN), project.getId(), "127.0.0.1");

        Scan finished = stored.values().iterator().next();
        assertThat(finished.getStatus()).isEqualTo(ScanStatus.FAILED);
        assertThat(finished.getErrorCode()).isEqualTo("authentication_failed");
        assertThat(Files.notExists(cloner.directory)).isTrue();
        verify(auditService).record(
                any(),
                eq(AuditActions.SCAN_FAILED),
                eq("scan"),
                any(),
                eq("authentication_failed"),
                nullable(String.class));
    }

    @Test
    void rejectsASecondScanWhileOneIsRunning() {
        Project project = publicProject();
        when(projectRepository.findById(project.getId())).thenReturn(Optional.of(project));
        when(scanRepository.existsByProjectIdAndStatus(project.getId(), ScanStatus.RUNNING)).thenReturn(true);
        ScanService service = service(cipher, Runnable::run, new RecordingCloner());

        assertThatThrownBy(() -> service.start(principal(Role.ADMIN), project.getId(), "127.0.0.1"))
                .isInstanceOf(ScanInProgressException.class);
        verify(scanRepository, never()).save(any());
    }

    @Test
    void letsOnlyAnAdministratorStartAScan() {
        ScanService service = service(cipher, Runnable::run, new RecordingCloner());

        assertThatThrownBy(() -> service.start(principal(Role.READONLY), UUID.randomUUID(), "127.0.0.1"))
                .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(projectRepository);
    }

    @Test
    void rejectsAPrivateScanWhenTheKeyIsMissing() {
        Project project = projectWithToken();
        when(projectRepository.findById(project.getId())).thenReturn(Optional.of(project));
        ScanService service = service(new TokenCipher(new AppProperties()), Runnable::run, new RecordingCloner());

        assertThatThrownBy(() -> service.start(principal(Role.ADMIN), project.getId(), "127.0.0.1"))
                .isInstanceOf(TokenKeyMissingException.class);
        verify(scanRepository, never()).save(any());
    }

    @Test
    void doesNotFinishAScanAfterTheProjectIsDiscarded() {
        Project project = publicProject();
        lenient().when(projectRepository.findById(project.getId())).thenReturn(Optional.of(project));
        rememberSaves();
        when(scanRepository.findByProjectIdAndStatus(project.getId(), ScanStatus.RUNNING)).thenAnswer(invocation ->
                stored.values().stream()
                        .filter(scan -> scan.getStatus() == ScanStatus.RUNNING)
                        .toList());
        List<Runnable> queued = new ArrayList<>();
        RecordingCloner cloner = new RecordingCloner();
        ScanService service = service(cipher, queued::add, cloner);

        service.start(principal(Role.ADMIN), project.getId(), "127.0.0.1");
        service.discardProject(project.getId());
        queued.forEach(Runnable::run);

        assertThat(cloner.directory).isNull();
        verify(scanRepository).deleteByProjectId(project.getId());
        assertThat(stored.values()).noneMatch(scan -> scan.getStatus() == ScanStatus.COMPLETED);
    }

    @Test
    void marksAnInterruptedScanAsFailed() {
        Scan scan = Scan.start(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), Instant.parse("2026-01-01T00:00:00Z"));
        when(scanRepository.findByStatus(ScanStatus.RUNNING)).thenReturn(List.of(scan));
        ScanService service = service(cipher, Runnable::run, new RecordingCloner());

        service.markInterruptedScans();

        assertThat(scan.getStatus()).isEqualTo(ScanStatus.FAILED);
        assertThat(scan.getErrorCode()).isEqualTo("interrupted");
    }

    private void rememberSaves() {
        when(scanRepository.save(any())).thenAnswer(invocation -> {
            Scan scan = invocation.getArgument(0);
            stored.put(scan.getId(), scan);
            return scan;
        });
        lenient().when(scanRepository.findById(any())).thenAnswer(invocation -> Optional.ofNullable(stored.get(invocation.getArgument(0))));
    }

    private ScanService service(TokenCipher tokenCipher, Executor executor, RecordingCloner cloner) {
        return new ScanService(
                projectRepository,
                scanRepository,
                tokenCipher,
                cloner,
                new WorkspaceScanner(),
                new ScanProgressHub(),
                auditService,
                executor);
    }

    private Project projectWithToken() {
        UUID id = UUID.randomUUID();
        TokenCipher.SealedToken sealed = cipher.seal(id, TOKEN);
        return Project.create(
                id,
                "acme",
                "widget",
                "https://github.com/acme/widget",
                "main",
                sealed.iv(),
                sealed.ciphertext(),
                UUID.randomUUID(),
                Instant.parse("2026-01-01T00:00:00Z"));
    }

    private static Project publicProject() {
        return Project.create(
                UUID.randomUUID(),
                "acme",
                "widget",
                "https://github.com/acme/widget",
                "main",
                null,
                null,
                UUID.randomUUID(),
                Instant.parse("2026-01-01T00:00:00Z"));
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

    private static final class RecordingCloner implements RepositoryCloner {
        private Path directory;
        private String repositoryUrl;
        private String branch;
        private String token;
        private RuntimeException error;

        @Override
        public void cloneInto(Path directory, String repositoryUrl, String branch, String token) {
            this.directory = directory;
            this.repositoryUrl = repositoryUrl;
            this.branch = branch;
            this.token = token;
            if (error != null) {
                throw error;
            }
            try {
                Files.createDirectories(directory.resolve("src"));
                Files.writeString(directory.resolve("src/App.java"), "class App {}");
                Files.writeString(directory.resolve(".env"), "TOKEN=super-secret");
                Files.writeString(directory.resolve("secret.key"), "private");
                Files.writeString(directory.resolve("cert.pem"), "certificate");
                Files.createDirectories(directory.resolve("node_modules"));
                Files.writeString(directory.resolve("node_modules/lib.js"), "library");
            } catch (IOException exception) {
                throw new UncheckedIOException(exception);
            }
        }
    }
}
