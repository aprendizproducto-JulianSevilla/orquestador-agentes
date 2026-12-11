package com.orquestador.scans;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.FileVisitOption;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class WorkspaceScanner {

    static final int MAX_BYTES_PER_FILE = 1_048_576;

    public ScanWalk read(Path root, Progress progress) {
        List<Path> files = new ArrayList<>();
        int[] skipped = {0};
        try {
            Files.walkFileTree(root, EnumSet.noneOf(FileVisitOption.class), Integer.MAX_VALUE, new SimpleFileVisitor<>() {
                @Override
                public FileVisitResult preVisitDirectory(Path dir, BasicFileAttributes attributes) {
                    if (Files.isSymbolicLink(dir)) {
                        skipped[0]++;
                        return FileVisitResult.SKIP_SUBTREE;
                    }
                    if (!dir.equals(root) && ScanExclusions.isExcludedDirectory(dir.getFileName().toString())) {
                        skipped[0]++;
                        return FileVisitResult.SKIP_SUBTREE;
                    }
                    return FileVisitResult.CONTINUE;
                }

                @Override
                public FileVisitResult visitFile(Path file, BasicFileAttributes attributes) {
                    if (Files.isSymbolicLink(file) || !attributes.isRegularFile()) {
                        skipped[0]++;
                        return FileVisitResult.CONTINUE;
                    }
                    if (ScanExclusions.isExcludedFile(file.getFileName().toString())) {
                        skipped[0]++;
                        return FileVisitResult.CONTINUE;
                    }
                    files.add(file);
                    return FileVisitResult.CONTINUE;
                }

                @Override
                public FileVisitResult visitFileFailed(Path file, IOException exception) {
                    skipped[0]++;
                    return FileVisitResult.CONTINUE;
                }
            });
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }

        progress.update(0, skipped[0], files.size(), "counting");
        List<String> paths = new ArrayList<>();
        int read = 0;
        for (Path file : files) {
            try (InputStream input = Files.newInputStream(file)) {
                input.readNBytes(MAX_BYTES_PER_FILE);
            } catch (IOException exception) {
                skipped[0]++;
                progress.update(read, skipped[0], files.size(), "reading");
                continue;
            }
            read++;
            paths.add(root.relativize(file).toString().replace('\\', '/'));
            progress.update(read, skipped[0], files.size(), "reading");
        }
        paths.sort(Comparator.naturalOrder());
        return new ScanWalk(List.copyOf(paths), read, skipped[0]);
    }

    @FunctionalInterface
    public interface Progress {
        void update(int filesRead, int filesSkipped, int total, String stage);
    }

    public record ScanWalk(List<String> paths, int filesRead, int filesSkipped) {
    }
}
