package com.orquestador.projects;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.chat.ChatService;
import com.orquestador.crypto.TokenCipher;
import com.orquestador.projects.dto.ConnectProjectRequest;
import com.orquestador.projects.dto.ProjectResponse;
import com.orquestador.scans.ScanService;
import com.orquestador.users.AuthorizationPolicy;
import com.orquestador.users.UserPrincipal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

@Service
public class ProjectService {

    private static final int MAX_AUDIT_DETAIL = 80;

    private final ProjectRepository projectRepository;
    private final ScanService scanService;
    private final ChatService chatService;
    private final TokenCipher tokenCipher;
    private final AuditService auditService;

    public ProjectService(
            ProjectRepository projectRepository,
            ScanService scanService,
            ChatService chatService,
            TokenCipher tokenCipher,
            AuditService auditService) {
        this.projectRepository = projectRepository;
        this.scanService = scanService;
        this.chatService = chatService;
        this.tokenCipher = tokenCipher;
        this.auditService = auditService;
    }

    public ProjectResponse connect(UserPrincipal principal, ConnectProjectRequest request, String ipAddress) {
        requireManager(principal);
        GitHubRepositoryUrl repository = GitHubRepositoryUrl.parse(request.repositoryUrl());
        String branch = BranchNames.normalize(request.branch());
        UUID id = UUID.randomUUID();
        String tokenIv = null;
        String tokenCiphertext = null;
        if (request.token() != null) {
            TokenCipher.SealedToken sealed = tokenCipher.seal(id, request.token());
            tokenIv = sealed.iv();
            tokenCiphertext = sealed.ciphertext();
        }
        Instant now = Instant.now();
        Project project = Project.create(
                id,
                repository.owner(),
                repository.name(),
                repository.normalized(),
                branch,
                tokenIv,
                tokenCiphertext,
                principal.getId(),
                now);
        projectRepository.save(project);
        auditService.record(
                principal.getId(),
                AuditActions.PROJECT_CREATED,
                "project",
                id.toString(),
                detail(repository.owner(), repository.name()),
                ipAddress);
        return ProjectResponse.from(project);
    }

    public List<ProjectResponse> list() {
        return projectRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(ProjectResponse::from)
                .toList();
    }

    public void delete(UserPrincipal principal, UUID id, String ipAddress) {
        requireManager(principal);
        Project project = projectRepository.findById(id).orElseThrow(ProjectNotFoundException::new);
        scanService.discardProject(id);
        chatService.discardProject(id);
        projectRepository.deleteById(id);
        auditService.record(
                principal.getId(),
                AuditActions.PROJECT_DELETED,
                "project",
                id.toString(),
                detail(project.getOwner(), project.getName()),
                ipAddress);
    }

    private static void requireManager(UserPrincipal principal) {
        if (principal == null || !AuthorizationPolicy.canManageProjects(principal.getRole())) {
            throw new AccessDeniedException("forbidden");
        }
    }

    private static String detail(String owner, String name) {
        String value = owner + "/" + name;
        return value.length() <= MAX_AUDIT_DETAIL ? value : value.substring(0, MAX_AUDIT_DETAIL);
    }
}
