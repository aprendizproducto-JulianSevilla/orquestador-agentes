package com.orquestador.reports;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.chat.AgentRole;
import com.orquestador.chat.ChatRepository;
import com.orquestador.projects.Project;
import com.orquestador.projects.ProjectNotFoundException;
import com.orquestador.projects.ProjectRepository;
import com.orquestador.scans.Scan;
import com.orquestador.scans.ScanRepository;
import com.orquestador.scans.ScanStatus;
import com.orquestador.scans.dto.ScanSummary;
import com.orquestador.users.UserPrincipal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

@Service
public class ReportService {

    static final int ANALYSIS_WEIGHT = 25;
    static final int DEVELOPMENT_WEIGHT = 50;
    static final int QA_WEIGHT = 25;

    private static final Map<String, String> FAILURES = Map.of(
            "clone_failed", "No se pudo clonar el repositorio.",
            "authentication_failed", "GitHub rechazó el acceso. Revisa el token.",
            "branch_not_found", "La rama no existe en el repositorio.",
            "token_unreadable", "No se pudo leer el token guardado.",
            "token_key_missing", "El servidor no está listo para guardar tokens.",
            "scan_failed", "El escaneo no pudo terminar.",
            "interrupted", "El escaneo se interrumpió.");

    private final ProjectRepository projectRepository;
    private final ScanRepository scanRepository;
    private final ChatRepository chatRepository;
    private final AuditService auditService;
    private final PdfReportWriter pdfWriter = new PdfReportWriter();

    public ReportService(
            ProjectRepository projectRepository,
            ScanRepository scanRepository,
            ChatRepository chatRepository,
            AuditService auditService) {
        this.projectRepository = projectRepository;
        this.scanRepository = scanRepository;
        this.chatRepository = chatRepository;
        this.auditService = auditService;
    }

    public ReportContent report(UUID projectId) {
        Project project = projectRepository.findById(projectId).orElseThrow(ProjectNotFoundException::new);
        List<Scan> scans = scanRepository.findByProjectIdOrderByStartedAtDesc(projectId);
        Scan latest = scans.isEmpty() ? null : scans.get(0);
        int analysis = latest == null ? 0 : latest.getPercent();
        int development = 0;
        int qa = 0;
        int overall = (analysis * ANALYSIS_WEIGHT + development * DEVELOPMENT_WEIGHT + qa * QA_WEIGHT + 50) / 100;
        return new ReportContent(
                project.getId(),
                project.getOwner(),
                project.getName(),
                project.getBranch(),
                overall,
                List.of(
                        new AreaProgress("ANALYSIS", "Análisis", ANALYSIS_WEIGHT, analysis),
                        new AreaProgress("DEVELOPMENT", "Desarrollo", DEVELOPMENT_WEIGHT, development),
                        new AreaProgress("QA", "QA", QA_WEIGHT, qa)),
                done(project, latest),
                pending(latest),
                risks(latest),
                scans.stream().map(ScanSummary::from).toList());
    }

    public ReportDownload download(UserPrincipal principal, UUID projectId, ReportFormat format, String ipAddress) {
        if (principal == null) {
            throw new AccessDeniedException("forbidden");
        }
        ReportContent content = report(projectId);
        String filename = "informe-" + content.owner() + "-" + content.name() + extension(format);
        byte[] body = switch (format) {
            case MARKDOWN -> ReportText.markdown(content).getBytes(StandardCharsets.UTF_8);
            case PDF -> pdfWriter.write(content);
        };
        auditService.record(
                principal.getId(),
                AuditActions.REPORT_EXPORTED,
                "report",
                projectId.toString(),
                "format=" + format.name().toLowerCase(),
                ipAddress);
        return new ReportDownload(filename, mediaType(format), body);
    }

    private List<String> done(Project project, Scan latest) {
        List<String> items = new ArrayList<>();
        items.add("Repositorio " + project.getOwner() + "/" + project.getName() + " conectado en la rama " + project.getBranch() + ".");
        if (latest != null && latest.getStatus() == ScanStatus.COMPLETED) {
            items.add("Escaneo completado: "
                    + count(latest.getFilesRead(), "archivo leído", "archivos leídos")
                    + " y "
                    + count(latest.getFilesSkipped(), "omitido", "omitidos")
                    + ".");
        }
        for (AgentRole agent : AgentRole.values()) {
            long messages = chatRepository.countByProjectIdAndAgent(project.getId(), agent);
            if (messages > 0) {
                items.add(agentLabel(agent) + ": " + count(messages, "mensaje en el chat", "mensajes en el chat") + ".");
            }
        }
        return List.copyOf(items);
    }

    private static List<String> pending(Scan latest) {
        List<String> items = new ArrayList<>();
        if (latest == null) {
            items.add("Todavía no se ha escaneado.");
        } else if (latest.getStatus() == ScanStatus.RUNNING) {
            items.add("El escaneo sigue en curso (" + latest.getPercent() + " %).");
        } else if (latest.getStatus() == ScanStatus.FAILED) {
            items.add("Hay que repetir el escaneo.");
        } else if (latest.getFilesRead() == 0) {
            items.add("El escaneo no leyó archivos.");
        }
        items.add("El desarrollo todavía no tiene tareas.");
        items.add("QA todavía no tiene revisión.");
        return List.copyOf(items);
    }

    private static List<String> risks(Scan latest) {
        List<String> items = new ArrayList<>();
        if (latest != null && latest.getStatus() == ScanStatus.FAILED) {
            items.add(FAILURES.getOrDefault(latest.getErrorCode(), "El escaneo falló."));
        }
        if (latest != null
                && (latest.getStatus() == ScanStatus.COMPLETED || latest.getStatus() == ScanStatus.FAILED)
                && latest.getFilesSkipped() > 0) {
            items.add("El último escaneo omitió "
                    + count(latest.getFilesSkipped(), "archivo o carpeta", "archivos o carpetas")
                    + " (exclusiones, enlaces o archivos que no se pudieron leer).");
        }
        if (latest == null || latest.getStatus() != ScanStatus.COMPLETED) {
            items.add("No hay un escaneo completado, así que el chat no puede citar archivos.");
        }
        if (items.isEmpty()) {
            items.add("No hay riesgos registrados.");
        }
        return List.copyOf(items);
    }

    private static String agentLabel(AgentRole agent) {
        return switch (agent) {
            case ANALYST -> "Analista";
            case DEVELOPER -> "Desarrollador";
            case QA -> "QA";
        };
    }

    private static String count(long value, String singular, String plural) {
        return value + " " + (value == 1 ? singular : plural);
    }

    private static String extension(ReportFormat format) {
        return format == ReportFormat.PDF ? ".pdf" : ".md";
    }

    private static String mediaType(ReportFormat format) {
        return format == ReportFormat.PDF ? "application/pdf" : "text/markdown;charset=UTF-8";
    }
}
