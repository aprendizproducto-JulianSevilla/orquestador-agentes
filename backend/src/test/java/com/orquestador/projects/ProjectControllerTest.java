package com.orquestador.projects;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.orquestador.audit.AuditService;
import com.orquestador.common.web.ProblemResponses;
import com.orquestador.config.SecurityConfig;
import com.orquestador.crypto.TokenKeyMissingException;
import com.orquestador.scans.ScanController;
import com.orquestador.scans.ScanInProgressException;
import com.orquestador.scans.ScanService;
import com.orquestador.scans.dto.ScanResponse;
import com.orquestador.scans.dto.ScanSummary;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserPrincipal;
import com.orquestador.users.UserStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = {ProjectController.class, ScanController.class})
@Import({SecurityConfig.class, ProblemResponses.class})
class ProjectControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ProjectService projectService;

    @MockitoBean
    private ScanService scanService;

    @MockitoBean
    private AuditService auditService;

    @MockitoBean
    private UserDetailsService userDetailsService;

    @Test
    void requiresASessionToListProjectsAndToWatchAScan() throws Exception {
        mockMvc.perform(get("/api/projects"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("unauthenticated"));

        mockMvc.perform(get("/api/projects/" + UUID.randomUUID() + "/scans/" + UUID.randomUUID() + "/events"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsAProjectBodyWithoutTheRepository() throws Exception {
        mockMvc.perform(post("/api/projects")
                        .with(csrf())
                        .with(user(principal(Role.ADMIN)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"repositoryUrl\":\"\",\"branch\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("validation_error"));
    }

    @Test
    void returnsTheProjectWithoutATokenField() throws Exception {
        UUID id = UUID.randomUUID();
        when(projectService.connect(any(), any(), any())).thenReturn(new com.orquestador.projects.dto.ProjectResponse(
                id,
                "acme",
                "widget",
                "https://github.com/acme/widget",
                "main",
                true,
                Instant.parse("2026-01-01T00:00:00Z")));

        mockMvc.perform(post("/api/projects")
                        .with(csrf())
                        .with(user(principal(Role.ADMIN)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"repositoryUrl\":\"https://github.com/acme/widget\",\"branch\":\"main\",\"token\":\"ghp_test_token_value_123456\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.tokenConfigured").value(true))
                .andExpect(jsonPath("$.token").doesNotExist())
                .andExpect(jsonPath("$.repositoryUrl").value("https://github.com/acme/widget"));
    }

    @Test
    void forbidsAReadOnlyPersonFromConnectingOrScanning() throws Exception {
        when(projectService.connect(any(), any(), any())).thenThrow(new AccessDeniedException("forbidden"));
        when(scanService.start(any(), any(), any())).thenThrow(new AccessDeniedException("forbidden"));
        UUID projectId = UUID.randomUUID();

        mockMvc.perform(post("/api/projects")
                        .with(csrf())
                        .with(user(principal(Role.READONLY)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"repositoryUrl\":\"https://github.com/acme/widget\",\"branch\":\"main\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("forbidden"));

        mockMvc.perform(post("/api/projects/" + projectId + "/scans")
                        .with(csrf())
                        .with(user(principal(Role.READONLY))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("forbidden"));
    }

    @Test
    void reportsAMissingProjectAndAScanAlreadyRunning() throws Exception {
        doThrow(new ProjectNotFoundException()).when(projectService).delete(any(), any(), any());
        when(scanService.start(any(), any(), any())).thenThrow(new ScanInProgressException());
        UUID projectId = UUID.randomUUID();

        mockMvc.perform(delete("/api/projects/" + projectId)
                        .with(csrf())
                        .with(user(principal(Role.ADMIN))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("project_not_found"));

        mockMvc.perform(post("/api/projects/" + projectId + "/scans")
                        .with(csrf())
                        .with(user(principal(Role.ADMIN))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("scan_in_progress"));
    }

    @Test
    void acceptsAScanAndReportsAMissingTokenKey() throws Exception {
        UUID projectId = UUID.randomUUID();
        UUID scanId = UUID.randomUUID();
        when(scanService.start(any(), any(), any())).thenReturn(new ScanResponse(
                scanId,
                projectId,
                "RUNNING",
                0,
                0,
                0,
                List.of(),
                null,
                "cloning",
                Instant.parse("2026-01-01T00:00:00Z"),
                null));

        mockMvc.perform(post("/api/projects/" + projectId + "/scans")
                        .with(csrf())
                        .with(user(principal(Role.ADMIN))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("RUNNING"))
                .andExpect(jsonPath("$.id").value(scanId.toString()));

        when(projectService.connect(any(), any(), any())).thenThrow(new TokenKeyMissingException());
        mockMvc.perform(post("/api/projects")
                        .with(csrf())
                        .with(user(principal(Role.ADMIN)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"repositoryUrl\":\"https://github.com/acme/widget\",\"branch\":\"main\",\"token\":\"ghp_test_token_value_123456\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("token_key_missing"));
    }

    @Test
    void listsEarlierScansWithoutFilePaths() throws Exception {
        UUID projectId = UUID.randomUUID();
        when(scanService.history(projectId)).thenReturn(List.of(new ScanSummary(
                UUID.randomUUID(),
                projectId,
                "COMPLETED",
                100,
                4,
                1,
                null,
                Instant.parse("2026-01-02T00:00:00Z"),
                Instant.parse("2026-01-02T00:01:00Z"))));

        mockMvc.perform(get("/api/projects/" + projectId + "/scans").with(user(principal(Role.READONLY))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].filesRead").value(4))
                .andExpect(jsonPath("$[0].status").value("COMPLETED"))
                .andExpect(jsonPath("$[0].paths").doesNotExist());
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
