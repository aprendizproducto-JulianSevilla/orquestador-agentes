package com.orquestador.scans;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public final class TemporaryWorkspace {

    private static final Logger log = LoggerFactory.getLogger(TemporaryWorkspace.class);

    private TemporaryWorkspace() {
    }

    public static void deleteQuietly(Path root) {
        if (root == null || Files.notExists(root)) {
            return;
        }
        try (Stream<Path> walk = Files.walk(root)) {
            List<Path> paths = walk.sorted(Comparator.reverseOrder()).toList();
            for (Path path : paths) {
                try {
                    Files.deleteIfExists(path);
                } catch (IOException exception) {
                    log.warn("Could not delete a temporary scan file ({})", exception.getClass().getSimpleName());
                }
            }
        } catch (IOException exception) {
            log.warn("Could not delete a temporary scan directory ({})", exception.getClass().getSimpleName());
        }
    }
}
