package com.orquestador.chat;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "chat_messages")
public class ChatMessage {

    @Id
    private UUID id;

    @Indexed
    private UUID projectId;

    private ChatRole role;

    private AgentRole agent;

    private String content;

    private List<Citation> citations = new ArrayList<>();

    private UUID authorId;

    private Instant createdAt;

    protected ChatMessage() {
    }

    public static ChatMessage user(UUID id, UUID projectId, AgentRole agent, String content, UUID authorId, Instant createdAt) {
        ChatMessage message = new ChatMessage();
        message.id = id;
        message.projectId = projectId;
        message.role = ChatRole.USER;
        message.agent = agent;
        message.content = content;
        message.authorId = authorId;
        message.createdAt = createdAt;
        return message;
    }

    public static ChatMessage assistant(
            UUID id,
            UUID projectId,
            AgentRole agent,
            String content,
            List<Citation> citations,
            Instant createdAt) {
        ChatMessage message = new ChatMessage();
        message.id = id;
        message.projectId = projectId;
        message.role = ChatRole.ASSISTANT;
        message.agent = agent;
        message.content = content;
        message.citations = new ArrayList<>(citations);
        message.createdAt = createdAt;
        return message;
    }

    public UUID getId() {
        return id;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public ChatRole getRole() {
        return role;
    }

    public AgentRole getAgent() {
        return agent;
    }

    public String getContent() {
        return content;
    }

    public List<Citation> getCitations() {
        return citations == null ? List.of() : List.copyOf(citations);
    }

    public UUID getAuthorId() {
        return authorId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
