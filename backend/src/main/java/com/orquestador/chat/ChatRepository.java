package com.orquestador.chat;

import java.util.List;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ChatRepository extends MongoRepository<ChatMessage, UUID> {

    List<ChatMessage> findByProjectIdOrderByCreatedAtAsc(UUID projectId);

    long countByProjectIdAndAgent(UUID projectId, AgentRole agent);

    void deleteByProjectId(UUID projectId);
}
