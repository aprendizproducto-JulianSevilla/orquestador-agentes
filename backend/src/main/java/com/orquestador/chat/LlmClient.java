package com.orquestador.chat;

public interface LlmClient {

    LlmReply complete(LlmRequest request);
}
