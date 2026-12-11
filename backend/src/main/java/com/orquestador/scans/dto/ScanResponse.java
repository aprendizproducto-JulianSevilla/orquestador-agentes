package com.orquestador.scans.dto;

import com.orquestador.scans.Scan;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ScanResponse(
        UUID id,
        UUID projectId,
        String status,
        int percent,
        int filesRead,
        int filesSkipped,
        List<String> paths,
        String errorCode,
        String stage,
        Instant startedAt,
        Instant finishedAt) {

    public static ScanResponse from(Scan scan) {
        return new ScanResponse(
                scan.getId(),
                scan.getProjectId(),
                scan.getStatus().name(),
                scan.getPercent(),
                scan.getFilesRead(),
                scan.getFilesSkipped(),
                scan.getPaths(),
                scan.getErrorCode(),
                scan.getStage(),
                scan.getStartedAt(),
                scan.getFinishedAt());
    }
}
