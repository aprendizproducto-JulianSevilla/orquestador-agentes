package com.orquestador.scans;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.crypto.TokenCipher;
import com.orquestador.crypto.TokenKeyMissingException;
import com.orquestador.crypto.TokenUnreadableException;
import com.orquestador.projects.Project;
import com.orquestador.projects.ProjectNotFoundException;
import com.orquestador.projects.ProjectRepository;
import com.orquestador.scans.dto.ScanResponse;
import com.orquestador.scans.dto.ScanSummary;
import com.orquestador.users.AuthorizationPolicy;
import com.orquestador.users.UserPrincipal;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executor;
import java.util.concurrent.Future;
import java.util.concurrent.FutureTask;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class ScanService {

    private static final Logger log = LoggerFactory.getLogger(ScanService.class);

    private final ProjectRepository projectRepository;
    private final ScanRepository scanRepository;
    private final TokenCipher tokenCipher;
    private final RepositoryCloner cloner;
    private final WorkspaceScanner scanner;
    private final ScanProgressHub hub;
    private final AuditService auditService;
    private final Executor scanExecutor;
    private final Object scanLock = new Object();
    private final ConcurrentHashMap<UUID, Future<?>> tasks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<UUID, Boolean> cancelled = new ConcurrentHashMap<>();

    public ScanService(
            ProjectRepository projectRepository,
            ScanRepository scanRepository,
            TokenCipher tokenCipher,
            RepositoryCloner cloner,
            WorkspaceScanner scanner,
            ScanProgressHub hub,
            AuditService auditService,
            @Qualifier("scanExecutor") Executor scanExecutor) {
        this.projectRepository = projectRepository;
        this.scanRepository = scanRepository;
        this.tokenCipher = tokenCipher;
        this.cloner = cloner;
        this.scanner = scanner;
        this.hub = hub;
        this.auditService = auditService;
        this.scanExecutor = scanExecutor;
    }

    public ScanResponse start(UserPrincipal principal, UUID projectId, String ipAddress) {
        requireManager(principal);
        Project project = projectRepository.findById(projectId).orElseThrow(ProjectNotFoundException::new);
        if (project.hasToken() && !tokenCipher.isConfigured()) {
            throw new TokenKeyMissingException();
        }
        synchronized (scanLock) {
            if (scanRepository.existsByProjectIdAndStatus(projectId, ScanStatus.RUNNING)) {
                throw new ScanInProgressException();
            }
            Scan scan = Scan.start(UUID.randomUUID(), projectId, principal.getId(), Instant.now());
            scanRepository.save(scan);
            auditService.record(
                    principal.getId(),
                    AuditActions.SCAN_STARTED,
                    "scan",
                    scan.getId().toString(),
                    "started",
                    ipAddress);
            ScanResponse accepted = ScanResponse.from(scan);
            if (!schedule(scan.getId())) {
                return ScanResponse.from(scanRepository.findById(scan.getId()).orElse(scan));
            }
            return accepted;
        }
    }

    public ScanResponse latest(UUID projectId) {
        if (!projectRepository.existsById(projectId)) {
            throw new ProjectNotFoundException();
        }
        Scan scan = scanRepository.findFirstByProjectIdOrderByStartedAtDesc(projectId)
                .orElseThrow(ScanNotFoundException::new);
        return ScanResponse.from(scan);
    }

    public List<ScanSummary> history(UUID projectId) {
        if (!projectRepository.existsById(projectId)) {
            throw new ProjectNotFoundException();
        }
        return scanRepository.findByProjectIdOrderByStartedAtDesc(projectId).stream()
                .map(ScanSummary::from)
                .toList();
    }

    public SseEmitter events(UUID projectId, UUID scanId) {
        synchronized (scanLock) {
            Scan scan = scanRepository.findByIdAndProjectId(scanId, projectId).orElseThrow(ScanNotFoundException::new);
            return hub.subscribe(scan);
        }
    }

    public void discardProject(UUID projectId) {
        synchronized (scanLock) {
            for (Scan scan : scanRepository.findByProjectIdAndStatus(projectId, ScanStatus.RUNNING)) {
                cancelled.put(scan.getId(), Boolean.TRUE);
                Future<?> task = tasks.get(scan.getId());
                if (task != null) {
                    task.cancel(true);
                }
                hub.close(scan.getId());
            }
            scanRepository.deleteByProjectId(projectId);
        }
    }

    public void markInterruptedScans() {
        synchronized (scanLock) {
            for (Scan scan : scanRepository.findByStatus(ScanStatus.RUNNING)) {
                scan.fail(scan.getPercent(), scan.getFilesRead(), scan.getFilesSkipped(), "interrupted", Instant.now());
                scanRepository.save(scan);
                hub.publish(scan, false);
                auditService.record(
                        scan.getCreatedBy(),
                        AuditActions.SCAN_FAILED,
                        "scan",
                        scan.getId().toString(),
                        "interrupted",
                        null);
            }
        }
    }

    private boolean schedule(UUID scanId) {
        FutureTask<Void> task = new FutureTask<>(() -> {
            executeScan(scanId);
            return null;
        });
        tasks.put(scanId, task);
        try {
            scanExecutor.execute(task);
            return true;
        } catch (RejectedExecutionException exception) {
            tasks.remove(scanId);
            fail(scanId, "scan_failed");
            return false;
        }
    }

    private void executeScan(UUID scanId) {
        Path workspace = null;
        try {
            Scan scan = loadRunning(scanId);
            if (scan == null) {
                return;
            }
            Project project = projectRepository.findById(scan.getProjectId()).orElse(null);
            if (project == null || stopped(scanId)) {
                return;
            }
            workspace = Files.createTempDirectory("orquestador-scan-");
            publish(scan, 5, 0, 0, "cloning");
            if (stopped(scanId)) {
                return;
            }
            String token = openToken(project);
            cloner.cloneInto(workspace, project.getRepositoryUrl(), project.getBranch(), token);
            if (stopped(scanId)) {
                return;
            }
            publish(scan, 10, 0, 0, "counting");
            WorkspaceScanner.ScanWalk walk = scanner.read(workspace, (filesRead, filesSkipped, total, stage) -> {
                if (stopped(scanId)) {
                    return;
                }
                publish(scan, percentFor(filesRead, total, stage), filesRead, filesSkipped, stage);
            });
            if (stopped(scanId)) {
                return;
            }
            synchronized (scanLock) {
                if (stopped(scanId) || scanRepository.findById(scanId).isEmpty()) {
                    return;
                }
                scan.complete(walk.filesRead(), walk.filesSkipped(), walk.paths(), Instant.now());
                scanRepository.save(scan);
                hub.publish(scan, true);
                auditService.record(
                        scan.getCreatedBy(),
                        AuditActions.SCAN_COMPLETED,
                        "scan",
                        scanId.toString(),
                        "files=" + walk.filesRead(),
                        null);
            }
        } catch (CloneFailedException exception) {
            fail(scanId, exception.code());
        } catch (TokenUnreadableException exception) {
            fail(scanId, "token_unreadable");
        } catch (TokenKeyMissingException exception) {
            fail(scanId, "token_key_missing");
        } catch (IOException | RuntimeException exception) {
            log.warn("Scan {} failed ({})", scanId, exception.getClass().getSimpleName());
            fail(scanId, "scan_failed");
        } finally {
            TemporaryWorkspace.deleteQuietly(workspace);
            tasks.remove(scanId);
            cancelled.remove(scanId);
        }
    }

    private Scan loadRunning(UUID scanId) {
        synchronized (scanLock) {
            if (stopped(scanId)) {
                return null;
            }
            return scanRepository.findById(scanId)
                    .filter(scan -> scan.getStatus() == ScanStatus.RUNNING)
                    .orElse(null);
        }
    }

    private String openToken(Project project) {
        if (!project.hasToken()) {
            return null;
        }
        return tokenCipher.open(project.getId(), project.getTokenIv(), project.getTokenCiphertext());
    }

    private void publish(Scan scan, int percent, int filesRead, int filesSkipped, String stage) {
        synchronized (scanLock) {
            if (stopped(scan.getId()) || scanRepository.findById(scan.getId()).isEmpty()) {
                return;
            }
            if (scan.getPercent() == percent
                    && filesRead == scan.getFilesRead()
                    && filesSkipped == scan.getFilesSkipped()
                    && stage.equals(scan.getStage())) {
                return;
            }
            scan.progress(percent, filesRead, filesSkipped, stage);
            scanRepository.save(scan);
            hub.publish(scan, false);
        }
    }

    private void fail(UUID scanId, String code) {
        synchronized (scanLock) {
            if (cancelled.containsKey(scanId)) {
                return;
            }
            Scan scan = scanRepository.findById(scanId).orElse(null);
            if (scan == null || scan.getStatus() != ScanStatus.RUNNING) {
                return;
            }
            scan.fail(scan.getPercent(), scan.getFilesRead(), scan.getFilesSkipped(), code, Instant.now());
            scanRepository.save(scan);
            hub.publish(scan, false);
            auditService.record(
                    scan.getCreatedBy(),
                    AuditActions.SCAN_FAILED,
                    "scan",
                    scanId.toString(),
                    code,
                    null);
        }
    }

    private boolean stopped(UUID scanId) {
        return cancelled.containsKey(scanId) || Thread.currentThread().isInterrupted();
    }

    private static int percentFor(int filesRead, int total, String stage) {
        if ("counting".equals(stage)) {
            return 12;
        }
        if (total <= 0) {
            return 90;
        }
        return Math.min(95, 15 + (int) (75L * filesRead / total));
    }

    private static void requireManager(UserPrincipal principal) {
        if (principal == null || !AuthorizationPolicy.canManageProjects(principal.getRole())) {
            throw new AccessDeniedException("forbidden");
        }
    }
}
