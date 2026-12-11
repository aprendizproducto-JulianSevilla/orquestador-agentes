package com.orquestador.chat.dto;

import com.orquestador.chat.AgentRole;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record PostChatRequest(
        @NotNull(message = "Elige un agente.")
        AgentRole agent,
        @NotBlank(message = "Escribe un mensaje.")
        @Size(max = 4000, message = "El mensaje es demasiado largo.")
        String message) {

    public PostChatRequest {
        if (message != null) {
            message = message.trim();
        }
    }

    @Override
    public String toString() {
        return "PostChatRequest[agent=" + agent + ", messageLength=" + (message == null ? 0 : message.length()) + "]";
    }
}
