package com.orquestador.scans;

import com.orquestador.scans.dto.ScanProgressEvent;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Component
public class ScanProgressHub {

    static final long TIMEOUT_MS = 300_000L;

    private final ConcurrentHashMap<UUID, CopyOnWriteArrayList<SseEmitter>> subscribers = new ConcurrentHashMap<>();

    public synchronized SseEmitter subscribe(Scan scan) {
        SseEmitter emitter = new SseEmitter(TIMEOUT_MS);
        if (scan.getStatus() == ScanStatus.RUNNING) {
            subscribers.computeIfAbsent(scan.getId(), id -> new CopyOnWriteArrayList<>()).add(emitter);
            emitter.onCompletion(() -> remove(scan.getId(), emitter));
            emitter.onTimeout(() -> remove(scan.getId(), emitter));
            emitter.onError(error -> remove(scan.getId(), emitter));
        }
        if (!send(emitter, scan, true)) {
            remove(scan.getId(), emitter);
            return emitter;
        }
        if (scan.getStatus() != ScanStatus.RUNNING) {
            emitter.complete();
        }
        return emitter;
    }

    public synchronized void publish(Scan scan, boolean includePaths) {
        CopyOnWriteArrayList<SseEmitter> emitters = subscribers.get(scan.getId());
        if (emitters == null) {
            return;
        }
        boolean terminal = scan.getStatus() != ScanStatus.RUNNING;
        for (SseEmitter emitter : List.copyOf(emitters)) {
            if (!send(emitter, scan, includePaths)) {
                emitters.remove(emitter);
                continue;
            }
            if (terminal) {
                emitter.complete();
                emitters.remove(emitter);
            }
        }
        if (terminal || emitters.isEmpty()) {
            subscribers.remove(scan.getId());
        }
    }

    public synchronized void close(UUID scanId) {
        CopyOnWriteArrayList<SseEmitter> emitters = subscribers.remove(scanId);
        if (emitters == null) {
            return;
        }
        for (SseEmitter emitter : emitters) {
            emitter.complete();
        }
    }

    private boolean send(SseEmitter emitter, Scan scan, boolean includePaths) {
        String name = switch (scan.getStatus()) {
            case COMPLETED -> "completed";
            case FAILED -> "failed";
            default -> "progress";
        };
        try {
            emitter.send(SseEmitter.event()
                    .name(name)
                    .data(ScanProgressEvent.from(scan, includePaths), MediaType.APPLICATION_JSON));
            return true;
        } catch (IOException | IllegalStateException exception) {
            return false;
        }
    }

    private synchronized void remove(UUID scanId, SseEmitter emitter) {
        CopyOnWriteArrayList<SseEmitter> emitters = subscribers.get(scanId);
        if (emitters == null) {
            return;
        }
        emitters.remove(emitter);
        if (emitters.isEmpty()) {
            subscribers.remove(scanId);
        }
    }
}
