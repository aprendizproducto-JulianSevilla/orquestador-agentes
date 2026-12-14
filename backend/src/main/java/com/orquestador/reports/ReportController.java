package com.orquestador.reports;

import com.orquestador.common.web.ClientAddress;
import com.orquestador.users.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{projectId}/report")
@Tag(name = "Report", description = "Informe del proyecto y descarga")
public class ReportController {

    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    @GetMapping
    @Operation(summary = "Devuelve el informe calculado del proyecto")
    public ReportContent report(@PathVariable UUID projectId) {
        return reportService.report(projectId);
    }

    @GetMapping("/markdown")
    @Operation(summary = "Descarga el informe en Markdown")
    public ResponseEntity<byte[]> markdown(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID projectId,
            HttpServletRequest httpRequest) {
        return file(reportService.download(principal, projectId, ReportFormat.MARKDOWN, ClientAddress.from(httpRequest)));
    }

    @GetMapping("/pdf")
    @Operation(summary = "Descarga el informe en PDF")
    public ResponseEntity<byte[]> pdf(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID projectId,
            HttpServletRequest httpRequest) {
        return file(reportService.download(principal, projectId, ReportFormat.PDF, ClientAddress.from(httpRequest)));
    }

    private static ResponseEntity<byte[]> file(ReportDownload download) {
        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(download.filename(), StandardCharsets.UTF_8)
                .build();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .contentType(MediaType.parseMediaType(download.mediaType()))
                .body(download.body());
    }
}
