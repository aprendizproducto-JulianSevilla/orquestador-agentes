package com.orquestador.scans.dto;

import com.orquestador.scans.Scan;
import java.time.Instant;
import java.util.UUID;

public record ScanSummary(
        UUID id,
        UUID projectId,
        String status,
        int percent,
        int filesRead,
        int filesSkipped,
        String errorCode,
        Instant startedAt,
        Instant finishedAt) {

    public static ScanSummary from(Scan scan) {
        return new ScanSummary(
                scan.getId(),
                scan.getProjectId(),
                scan.getStatus().name(),
                scan.getPercent(),
                scan.getFilesRead(),
                scan.getFilesSkipped(),
                scan.getErrorCode(),
                scan.getStartedAt(),
                scan.getFinishedAt());
    }
}
