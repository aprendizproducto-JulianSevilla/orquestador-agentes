package com.orquestador.audit;

import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface AuditRepository extends MongoRepository<AuditEvent, UUID> {
}
