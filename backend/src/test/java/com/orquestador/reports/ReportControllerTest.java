package com.orquestador.reports;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.orquestador.audit.AuditService;
import com.orquestador.common.web.ProblemResponses;
import com.orquestador.config.SecurityConfig;
import com.orquestador.projects.ProjectNotFoundException;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserPrincipal;
import com.orquestador.users.UserStatus;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ReportController.class)
@Import({SecurityConfig.class, ProblemResponses.class})
class ReportControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ReportService reportService;

    @MockitoBean
    private AuditService auditService;

    @MockitoBean
    private UserDetailsService userDetailsService;

    private final UUID projectId = UUID.fromString("11111111-1111-1111-1111-111111111111");

    @Test
    void anonymousCannotReadTheReport() throws Exception {
        mockMvc.perform(get("/api/projects/{id}/report", projectId)).andExpect(status().isUnauthorized());
    }

    @Test
    void memberReceivesTheWeightedReport() throws Exception {
        when(reportService.report(projectId)).thenReturn(new ReportContent(
                projectId,
                "acme",
                "widget",
                "main",
                25,
                List.of(new AreaProgress("ANALYSIS", "Análisis", 25, 100)),
                List.of("Escaneo completado: 4 archivos leídos y 1 omitido."),
                List.of("El desarrollo todavía no tiene tareas."),
                List.of("No hay riesgos registrados."),
                List.of()));

        mockMvc.perform(get("/api/projects/{id}/report", projectId).with(user(principal(Role.MEMBER))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overallPercent").value(25))
                .andExpect(jsonPath("$.areas[0].percent").value(100))
                .andExpect(jsonPath("$.done[0]").value("Escaneo completado: 4 archivos leídos y 1 omitido."));
    }

    @Test
    void markdownDownloadUsesTheSameSentences() throws Exception {
        when(reportService.download(any(), eq(projectId), eq(ReportFormat.MARKDOWN), nullable(String.class)))
                .thenReturn(new ReportDownload(
                        "informe-acme-widget.md",
                        "text/markdown;charset=UTF-8",
                        "# Informe de acme/widget\n".getBytes(StandardCharsets.UTF_8)));

        mockMvc.perform(get("/api/projects/{id}/report/markdown", projectId).with(user(principal(Role.READONLY))))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("text/markdown"))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.containsString("informe-acme-widget.md")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("# Informe de acme/widget")));
    }

    @Test
    void pdfDownloadKeepsThePdfHeader() throws Exception {
        when(reportService.download(any(), eq(projectId), eq(ReportFormat.PDF), nullable(String.class)))
                .thenReturn(new ReportDownload("informe-acme-widget.pdf", "application/pdf", "%PDF-1.4".getBytes(StandardCharsets.US_ASCII)));

        mockMvc.perform(get("/api/projects/{id}/report/pdf", projectId).with(user(principal(Role.ADMIN))))
                .andExpect(status().isOk())
                .andExpect(content().contentType("application/pdf"))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.containsString("informe-acme-widget.pdf")))
                .andExpect(content().bytes("%PDF-1.4".getBytes(StandardCharsets.US_ASCII)));
    }

    @Test
    void unknownProjectReturnsNotFound() throws Exception {
        when(reportService.report(projectId)).thenThrow(new ProjectNotFoundException());

        mockMvc.perform(get("/api/projects/{id}/report", projectId).with(user(principal(Role.READONLY))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("project_not_found"));
    }

    private static UserPrincipal principal(Role role) {
        User user = User.create(
                UUID.randomUUID(),
                role.name().toLowerCase() + "@example.com",
                "Ana",
                "hash",
                role,
                UserStatus.ACTIVE,
                Instant.parse("2026-01-01T00:00:00Z"));
        return new UserPrincipal(user);
    }
}
