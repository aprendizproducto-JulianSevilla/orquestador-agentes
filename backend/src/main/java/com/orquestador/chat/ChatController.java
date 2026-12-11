package com.orquestador.chat;

import com.orquestador.chat.dto.ChatMessageResponse;
import com.orquestador.chat.dto.PostChatRequest;
import com.orquestador.common.web.ClientAddress;
import com.orquestador.users.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{projectId}/chat")
@Tag(name = "Chat", description = "Preguntas sobre el código con citas")
public class ChatController {

    private final ChatService chatService;

    public ChatController(ChatService chatService) {
        this.chatService = chatService;
    }

    @GetMapping
    @Operation(summary = "Devuelve el historial del proyecto")
    public List<ChatMessageResponse> list(@PathVariable UUID projectId) {
        return chatService.list(projectId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Envía una pregunta a un agente")
    public ChatMessageResponse post(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID projectId,
            @Valid @RequestBody PostChatRequest request,
            HttpServletRequest httpRequest) {
        return chatService.post(principal, projectId, request, ClientAddress.from(httpRequest));
    }
}
