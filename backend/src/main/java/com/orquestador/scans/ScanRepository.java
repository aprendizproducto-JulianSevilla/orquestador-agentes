package com.orquestador.scans;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ScanRepository extends MongoRepository<Scan, UUID> {

    Optional<Scan> findFirstByProjectIdOrderByStartedAtDesc(UUID projectId);

    List<Scan> findByProjectIdOrderByStartedAtDesc(UUID projectId);

    Optional<Scan> findByIdAndProjectId(UUID id, UUID projectId);

    boolean existsByProjectIdAndStatus(UUID projectId, ScanStatus status);

    List<Scan> findByProjectIdAndStatus(UUID projectId, ScanStatus status);

    List<Scan> findByStatus(ScanStatus status);

    void deleteByProjectId(UUID projectId);
}
