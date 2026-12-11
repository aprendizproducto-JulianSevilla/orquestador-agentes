package com.orquestador.scans;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "scans")
public class Scan {

    @Id
    private UUID id;

    @Indexed
    private UUID projectId;

    private ScanStatus status;

    private int percent;

    private int filesRead;

    private int filesSkipped;

    private List<String> paths = new ArrayList<>();

    private String errorCode;

    private String stage;

    private UUID createdBy;

    private Instant startedAt;

    private Instant finishedAt;

    protected Scan() {
    }

    public static Scan start(UUID id, UUID projectId, UUID createdBy, Instant now) {
        Scan scan = new Scan();
        scan.id = id;
        scan.projectId = projectId;
        scan.status = ScanStatus.RUNNING;
        scan.percent = 0;
        scan.stage = "cloning";
        scan.createdBy = createdBy;
        scan.startedAt = now;
        return scan;
    }

    public void progress(int percent, int filesRead, int filesSkipped, String stage) {
        this.percent = percent;
        this.filesRead = filesRead;
        this.filesSkipped = filesSkipped;
        this.stage = stage;
    }

    public void complete(int filesRead, int filesSkipped, List<String> paths, Instant finishedAt) {
        this.status = ScanStatus.COMPLETED;
        this.percent = 100;
        this.filesRead = filesRead;
        this.filesSkipped = filesSkipped;
        this.paths = new ArrayList<>(paths);
        this.stage = "completed";
        this.errorCode = null;
        this.finishedAt = finishedAt;
    }

    public void fail(int percent, int filesRead, int filesSkipped, String errorCode, Instant finishedAt) {
        this.status = ScanStatus.FAILED;
        this.percent = percent;
        this.filesRead = filesRead;
        this.filesSkipped = filesSkipped;
        this.errorCode = errorCode;
        this.stage = "failed";
        this.finishedAt = finishedAt;
    }

    public UUID getId() {
        return id;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public ScanStatus getStatus() {
        return status;
    }

    public int getPercent() {
        return percent;
    }

    public int getFilesRead() {
        return filesRead;
    }

    public int getFilesSkipped() {
        return filesSkipped;
    }

    public List<String> getPaths() {
        return paths == null ? List.of() : List.copyOf(paths);
    }

    public String getErrorCode() {
        return errorCode;
    }

    public String getStage() {
        return stage;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }
}
