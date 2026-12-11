package com.orquestador.chat.dto;

import com.orquestador.chat.ChatMessage;
import com.orquestador.chat.Citation;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ChatMessageResponse(
        UUID id,
        UUID projectId,
        String role,
        String agent,
        String content,
        List<CitationResponse> citations,
        Instant createdAt) {

    public static ChatMessageResponse from(ChatMessage message) {
        List<CitationResponse> citations = message.getCitations().stream()
                .map(CitationResponse::from)
                .toList();
        return new ChatMessageResponse(
                message.getId(),
                message.getProjectId(),
                message.getRole().name(),
                message.getAgent().name(),
                message.getContent(),
                citations,
                message.getCreatedAt());
    }

    public record CitationResponse(String path, int line) {

        public static CitationResponse from(Citation citation) {
            return new CitationResponse(citation.getPath(), citation.getLine());
        }
    }
}
