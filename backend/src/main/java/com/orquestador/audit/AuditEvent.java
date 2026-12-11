package com.orquestador.audit;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "audit_events")
public class AuditEvent {

    @Id
    private UUID id;

    private UUID actorId;

    private String action;

    private String resourceType;

    private String resourceId;

    private String detail;

    private String ipAddress;

    private Instant createdAt;

    protected AuditEvent() {
    }

    public static AuditEvent create(
            UUID id,
            UUID actorId,
            String action,
            String resourceType,
            String resourceId,
            String detail,
            String ipAddress,
            Instant createdAt) {
        AuditEvent event = new AuditEvent();
        event.id = id;
        event.actorId = actorId;
        event.action = action;
        event.resourceType = resourceType;
        event.resourceId = resourceId;
        event.detail = detail;
        event.ipAddress = ipAddress;
        event.createdAt = createdAt;
        return event;
    }

    public UUID getId() {
        return id;
    }

    public UUID getActorId() {
        return actorId;
    }

    public String getAction() {
        return action;
    }

    public String getResourceType() {
        return resourceType;
    }

    public String getResourceId() {
        return resourceId;
    }

    public String getDetail() {
        return detail;
    }

    public String getIpAddress() {
        return ipAddress;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
