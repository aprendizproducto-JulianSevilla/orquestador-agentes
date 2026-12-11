package com.orquestador.chat;

import java.util.List;

public record LlmRequest(AgentRole agent, String message, List<String> paths, List<PriorMessage> history) {

    public record PriorMessage(String role, String content) {
    }
}
