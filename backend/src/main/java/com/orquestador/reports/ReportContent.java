package com.orquestador.reports;

import com.orquestador.scans.dto.ScanSummary;
import java.util.List;
import java.util.UUID;

public record ReportContent(
        UUID projectId,
        String owner,
        String name,
        String branch,
        int overallPercent,
        List<AreaProgress> areas,
        List<String> done,
        List<String> pending,
        List<String> risks,
        List<ScanSummary> history) {
}
