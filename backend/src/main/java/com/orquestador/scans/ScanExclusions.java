package com.orquestador.scans;

public final class ScanExclusions {

    private ScanExclusions() {
    }

    public static boolean isExcludedDirectory(String name) {
        return "node_modules".equals(name) || ".git".equals(name) || "dist".equals(name);
    }

    public static boolean isExcludedFile(String name) {
        return ".env".equals(name) || name.endsWith(".key") || name.endsWith(".pem");
    }
}
