package com.orquestador.scans.dto;

import com.orquestador.scans.Scan;
import com.orquestador.scans.ScanStatus;
import java.util.List;
import java.util.UUID;

public record ScanProgressEvent(
        UUID scanId,
        String status,
        int percent,
        int filesRead,
        int filesSkipped,
        String stage,
        List<String> paths,
        String errorCode) {

    public static ScanProgressEvent from(Scan scan, boolean includePaths) {
        boolean withPaths = includePaths || scan.getStatus() == ScanStatus.COMPLETED;
        return new ScanProgressEvent(
                scan.getId(),
                scan.getStatus().name(),
                scan.getPercent(),
                scan.getFilesRead(),
                scan.getFilesSkipped(),
                scan.getStage(),
                withPaths ? scan.getPaths() : null,
                scan.getErrorCode());
    }
}
