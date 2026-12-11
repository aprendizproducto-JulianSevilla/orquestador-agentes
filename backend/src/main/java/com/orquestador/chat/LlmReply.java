package com.orquestador.chat;

import java.util.List;

public record LlmReply(String content, List<Citation> citations) {
}
