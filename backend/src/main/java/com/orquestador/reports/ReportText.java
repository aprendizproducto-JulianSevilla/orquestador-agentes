package com.orquestador.reports;

import com.orquestador.scans.dto.ScanSummary;
import java.util.ArrayList;
import java.util.List;

final class ReportText {

    private ReportText() {
    }

    static String status(String status) {
        return switch (status) {
            case "RUNNING" -> "En curso";
            case "COMPLETED" -> "Listo";
            case "FAILED" -> "Falló";
            default -> status;
        };
    }

    static String markdown(ReportContent content) {
        StringBuilder text = new StringBuilder();
        text.append("# Informe de ").append(content.owner()).append('/').append(content.name()).append("\n\n");
        text.append("Rama: ").append(content.branch()).append("\n\n");
        text.append("## Avance general\n\n");
        text.append(content.overallPercent()).append(" %\n\n");
        text.append("## Áreas\n\n");
        for (AreaProgress area : content.areas()) {
            text.append("- ")
                    .append(area.label())
                    .append(" (peso ")
                    .append(area.weightPercent())
                    .append(" %): ")
                    .append(area.percent())
                    .append(" %\n");
        }
        appendList(text, "Hecho", content.done());
        appendList(text, "Pendiente", content.pending());
        appendList(text, "Riesgos", content.risks());
        text.append("\n## Historial de escaneos\n\n");
        if (content.history().isEmpty()) {
            text.append("Todavía no hay escaneos.\n");
            return text.toString();
        }
        text.append("| Inicio | Estado | Avance | Leídos | Omitidos |\n");
        text.append("| --- | --- | --- | --- | --- |\n");
        for (ScanSummary scan : content.history()) {
            text.append("| ")
                    .append(scan.startedAt())
                    .append(" | ")
                    .append(status(scan.status()))
                    .append(" | ")
                    .append(scan.percent())
                    .append(" % | ")
                    .append(scan.filesRead())
                    .append(" | ")
                    .append(scan.filesSkipped())
                    .append(" |\n");
        }
        return text.toString();
    }

    static List<String> lines(ReportContent content) {
        List<String> lines = new ArrayList<>();
        lines.add("Informe de " + content.owner() + "/" + content.name());
        lines.add("Rama: " + content.branch());
        lines.add("Avance general: " + content.overallPercent() + " %");
        lines.add("Áreas");
        for (AreaProgress area : content.areas()) {
            lines.add(area.label() + " (peso " + area.weightPercent() + " %): " + area.percent() + " %");
        }
        lines.add("Hecho");
        lines.addAll(content.done());
        lines.add("Pendiente");
        lines.addAll(content.pending());
        lines.add("Riesgos");
        lines.addAll(content.risks());
        lines.add("Historial de escaneos");
        if (content.history().isEmpty()) {
            lines.add("Todavía no hay escaneos.");
            return lines;
        }
        for (ScanSummary scan : content.history()) {
            lines.add(scan.startedAt()
                    + " "
                    + status(scan.status())
                    + " "
                    + scan.percent()
                    + " % leídos "
                    + scan.filesRead()
                    + " omitidos "
                    + scan.filesSkipped());
        }
        return lines;
    }

    private static void appendList(StringBuilder text, String title, List<String> items) {
        text.append("\n## ").append(title).append("\n\n");
        for (String item : items) {
            text.append("- ").append(item).append('\n');
        }
    }
}
