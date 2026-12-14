package com.orquestador.reports;

public record ReportDownload(String filename, String mediaType, byte[] body) {
}
