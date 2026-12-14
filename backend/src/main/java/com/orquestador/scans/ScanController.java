package com.orquestador.scans;

import com.orquestador.common.web.ClientAddress;
import com.orquestador.scans.dto.ScanResponse;
import com.orquestador.scans.dto.ScanSummary;
import com.orquestador.users.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/projects/{projectId}/scans")
@Tag(name = "Scans", description = "Escaneo de un repositorio conectado")
public class ScanController {

    private final ScanService scanService;

    public ScanController(ScanService scanService) {
        this.scanService = scanService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Empieza un escaneo")
    public ScanResponse start(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID projectId,
            HttpServletRequest httpRequest) {
        return scanService.start(principal, projectId, ClientAddress.from(httpRequest));
    }

    @GetMapping
    @Operation(summary = "Devuelve el historial de escaneos, del más reciente al más antiguo")
    public List<ScanSummary> history(@PathVariable UUID projectId) {
        return scanService.history(projectId);
    }

    @GetMapping("/latest")
    @Operation(summary = "Devuelve el escaneo más reciente")
    public ScanResponse latest(@PathVariable UUID projectId) {
        return scanService.latest(projectId);
    }

    @GetMapping(value = "/{scanId}/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(summary = "Sigue el avance del escaneo")
    public SseEmitter events(@PathVariable UUID projectId, @PathVariable UUID scanId) {
        return scanService.events(projectId, scanId);
    }
}
