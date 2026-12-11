package com.orquestador.audit;

import java.time.Instant;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class AuditService {

    static final int MAX_DETAIL_LENGTH = 80;

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    private final AuditRepository auditRepository;

    public AuditService(AuditRepository auditRepository) {
        this.auditRepository = auditRepository;
    }

    public void record(UUID actorId, String action, String resourceType, String resourceId, String detail, String ipAddress) {
        AuditEvent event = AuditEvent.create(
                UUID.randomUUID(),
                actorId,
                action,
                resourceType,
                resourceId,
                safeDetail(detail),
                ipAddress,
                Instant.now());
        auditRepository.save(event);
    }

    /**
     * Details are short reason codes. A longer value is dropped so a password or token
     * cannot be stored by mistake.
     */
    private String safeDetail(String detail) {
        if (detail == null || detail.isBlank()) {
            return null;
        }
        String trimmed = detail.trim();
        if (trimmed.length() > MAX_DETAIL_LENGTH) {
            log.warn("Dropped an audit detail because it was longer than {} characters", MAX_DETAIL_LENGTH);
            return "rejected_detail";
        }
        return trimmed;
    }
}
