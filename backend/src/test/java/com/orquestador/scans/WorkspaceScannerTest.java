package com.orquestador.scans;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledOnOs;
import org.junit.jupiter.api.condition.OS;

class WorkspaceScannerTest {

    @Test
    void readsAllowedFilesSkipsSecretsAndDeletesTheWorkspace() throws IOException {
        Path root = Files.createTempDirectory("scan-fixture-");
        Files.createDirectories(root.resolve("src/main"));
        Files.writeString(root.resolve("src/main/App.java"), "class App {}");
        Files.writeString(root.resolve("README.md"), "hola");
        Files.writeString(root.resolve(".env"), "TOKEN=super-secret");
        Files.writeString(root.resolve("secret.key"), "private");
        Files.writeString(root.resolve("cert.pem"), "certificate");
        Files.createDirectories(root.resolve("node_modules"));
        Files.writeString(root.resolve("node_modules/lib.js"), "library");
        Files.createDirectories(root.resolve(".git"));
        Files.writeString(root.resolve(".git/config"), "git");
        Files.createDirectories(root.resolve("dist"));
        Files.writeString(root.resolve("dist/app.js"), "bundle");
        Files.createDirectories(root.resolve("nested"));
        Files.writeString(root.resolve("nested/skip.key"), "hidden");

        WorkspaceScanner.ScanWalk walk = new WorkspaceScanner().read(root, (read, skipped, total, stage) -> { });
        TemporaryWorkspace.deleteQuietly(root);

        assertThat(walk.paths()).containsExactly("README.md", "src/main/App.java");
        assertThat(walk.filesRead()).isEqualTo(2);
        assertThat(walk.filesSkipped()).isEqualTo(7);
        assertThat(walk.paths()).noneMatch(path -> path.contains("super-secret") || path.endsWith(".key") || path.endsWith(".pem"));
        assertThat(Files.notExists(root)).isTrue();
    }

    @Test
    @EnabledOnOs(OS.LINUX)
    void doesNotFollowASymlink() throws IOException {
        Path root = Files.createTempDirectory("scan-link-");
        Path outside = Files.createTempDirectory("scan-outside-");
        try {
            Files.writeString(outside.resolve("Secret.java"), "secret");
            Files.createSymbolicLink(root.resolve("linked"), outside);
            Files.writeString(root.resolve("Keep.java"), "keep");

            WorkspaceScanner.ScanWalk walk = new WorkspaceScanner().read(root, (read, skipped, total, stage) -> { });

            assertThat(walk.paths()).containsExactly("Keep.java");
        } finally {
            TemporaryWorkspace.deleteQuietly(root);
            TemporaryWorkspace.deleteQuietly(outside);
        }
    }
}
