package com.orquestador.reports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.chat.AgentRole;
import com.orquestador.chat.ChatRepository;
import com.orquestador.projects.Project;
import com.orquestador.projects.ProjectRepository;
import com.orquestador.scans.Scan;
import com.orquestador.scans.ScanRepository;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserPrincipal;
import com.orquestador.users.UserStatus;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ReportServiceTest {

    @Mock
    private ProjectRepository projectRepository;

    @Mock
    private ScanRepository scanRepository;

    @Mock
    private ChatRepository chatRepository;

    @Mock
    private AuditService auditService;

    private ReportService service;
    private final UUID projectId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new ReportService(projectRepository, scanRepository, chatRepository, auditService);
        when(projectRepository.findById(projectId)).thenReturn(Optional.of(project()));
    }

    @Test
    void completedScanCountsOnlyTowardAnalysis() throws Exception {
        when(scanRepository.findByProjectIdOrderByStartedAtDesc(projectId)).thenReturn(List.of(completed(4, 1)));
        when(chatRepository.countByProjectIdAndAgent(projectId, AgentRole.ANALYST)).thenReturn(2L);

        ReportContent report = service.report(projectId);

        assertThat(report.overallPercent()).isEqualTo(25);
        assertThat(report.areas()).extracting(AreaProgress::id).containsExactly("ANALYSIS", "DEVELOPMENT", "QA");
        assertThat(report.areas()).extracting(AreaProgress::percent).containsExactly(100, 0, 0);
        assertThat(report.done()).contains(
                "Repositorio acme/widget conectado en la rama main.",
                "Escaneo completado: 4 archivos leídos y 1 omitido.",
                "Analista: 2 mensajes en el chat.");
        assertThat(report.pending()).containsExactly(
                "El desarrollo todavía no tiene tareas.",
                "QA todavía no tiene revisión.");
        assertThat(report.risks()).containsExactly(
                "El último escaneo omitió 1 archivo o carpeta (exclusiones, enlaces o archivos que no se pudieron leer).");
        assertThat(report.done()).noneMatch(item -> item.contains("src/"));
        assertThat(ReportText.markdown(report)).contains("Escaneo completado: 4 archivos leídos y 1 omitido.");
        assertThat(pdfText(service.download(principal(), projectId, ReportFormat.PDF, "127.0.0.1").body()))
                .contains("Escaneo completado: 4 archivos leídos y 1 omitido.");
        verify(auditService).record(
                any(),
                eq(AuditActions.REPORT_EXPORTED),
                eq("report"),
                eq(projectId.toString()),
                eq("format=pdf"),
                eq("127.0.0.1"));
    }

    @Test
    void missingScanLeavesTheWeightedTotalAtZero() {
        when(scanRepository.findByProjectIdOrderByStartedAtDesc(projectId)).thenReturn(List.of());

        ReportContent report = service.report(projectId);

        assertThat(report.overallPercent()).isZero();
        assertThat(report.areas()).extracting(AreaProgress::percent).containsExactly(0, 0, 0);
        assertThat(report.pending()).contains("Todavía no se ha escaneado.");
        assertThat(report.risks()).containsExactly("No hay un escaneo completado, así que el chat no puede citar archivos.");
        assertThat(report.history()).isEmpty();
        assertThat(ReportText.markdown(report)).contains("Todavía no hay escaneos.");
    }

    @Test
    void failedScanKeepsItsPercentAndReportsTheStoredError() {
        Scan scan = Scan.start(UUID.randomUUID(), projectId, UUID.randomUUID(), Instant.parse("2026-01-01T00:00:00Z"));
        scan.progress(40, 1, 2, "reading");
        scan.fail(40, 1, 2, "branch_not_found", Instant.parse("2026-01-01T00:02:00Z"));
        when(scanRepository.findByProjectIdOrderByStartedAtDesc(projectId)).thenReturn(List.of(scan));

        ReportContent report = service.report(projectId);

        assertThat(report.overallPercent()).isEqualTo(10);
        assertThat(report.areas().get(0).percent()).isEqualTo(40);
        assertThat(report.pending()).contains("Hay que repetir el escaneo.");
        assertThat(report.risks()).contains(
                "La rama no existe en el repositorio.",
                "No hay un escaneo completado, así que el chat no puede citar archivos.");
    }

    @Test
    void completedScanWithoutFilesAsksToReadSomething() {
        when(scanRepository.findByProjectIdOrderByStartedAtDesc(projectId)).thenReturn(List.of(completed(0, 0)));

        ReportContent report = service.report(projectId);

        assertThat(report.pending()).contains("El escaneo no leyó archivos.");
        assertThat(report.risks()).containsExactly("No hay riesgos registrados.");
    }

    private Scan completed(int filesRead, int filesSkipped) {
        Scan scan = Scan.start(UUID.randomUUID(), projectId, UUID.randomUUID(), Instant.parse("2026-01-01T00:00:00Z"));
        scan.complete(filesRead, filesSkipped, List.of(), Instant.parse("2026-01-01T00:01:00Z"));
        return scan;
    }

    private Project project() {
        return Project.create(
                projectId,
                "acme",
                "widget",
                "https://github.com/acme/widget",
                "main",
                null,
                null,
                UUID.randomUUID(),
                Instant.parse("2026-01-01T00:00:00Z"));
    }

    private static UserPrincipal principal() {
        User user = User.create(
                UUID.randomUUID(),
                "member@example.com",
                "Ana",
                "hash",
                Role.MEMBER,
                UserStatus.ACTIVE,
                Instant.parse("2026-01-01T00:00:00Z"));
        return new UserPrincipal(user);
    }

    private static String pdfText(byte[] body) throws IOException {
        try (PDDocument document = Loader.loadPDF(body)) {
            return new PDFTextStripper().getText(document);
        }
    }
}
