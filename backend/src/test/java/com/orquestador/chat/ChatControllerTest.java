package com.orquestador.chat;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.orquestador.audit.AuditService;
import com.orquestador.chat.dto.ChatMessageResponse;
import com.orquestador.common.web.ProblemResponses;
import com.orquestador.config.SecurityConfig;
import com.orquestador.projects.ProjectNotFoundException;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserPrincipal;
import com.orquestador.users.UserStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ChatController.class)
@Import({SecurityConfig.class, ProblemResponses.class})
class ChatControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ChatService chatService;

    @MockitoBean
    private AuditService auditService;

    @MockitoBean
    private UserDetailsService userDetailsService;

    private final UUID projectId = UUID.fromString("11111111-1111-1111-1111-111111111111");

    @Test
    void anonymousCannotReadTheHistory() throws Exception {
        mockMvc.perform(get("/api/projects/{id}/chat", projectId)).andExpect(status().isUnauthorized());
    }

    @Test
    void memberReceivesTheAssistantCitation() throws Exception {
        when(chatService.post(any(), eq(projectId), any(), nullable(String.class))).thenReturn(new ChatMessageResponse(
                UUID.randomUUID(),
                projectId,
                "ASSISTANT",
                "ANALYST",
                "Como analista, revisaría src/App.java:1.",
                List.of(new ChatMessageResponse.CitationResponse("src/App.java", 1)),
                Instant.parse("2026-01-01T00:00:01Z")));

        mockMvc.perform(post("/api/projects/{id}/chat", projectId)
                        .with(user(principal(Role.MEMBER)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"agent\":\"ANALYST\",\"message\":\"¿Qué hace App?\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.citations[0].path").value("src/App.java"))
                .andExpect(jsonPath("$.citations[0].line").value(1))
                .andExpect(jsonPath("$.content").value("Como analista, revisaría src/App.java:1."));
    }

    @Test
    void readonlyCannotPost() throws Exception {
        when(chatService.post(any(), eq(projectId), any(), nullable(String.class)))
                .thenThrow(new org.springframework.security.access.AccessDeniedException("forbidden"));

        mockMvc.perform(post("/api/projects/{id}/chat", projectId)
                        .with(user(principal(Role.READONLY)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"agent\":\"QA\",\"message\":\"¿Hay pruebas?\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("forbidden"));
    }

    @Test
    void pendingScanReturnsConflict() throws Exception {
        when(chatService.post(any(), eq(projectId), any(), nullable(String.class)))
                .thenThrow(new ChatNotReadyException());

        mockMvc.perform(post("/api/projects/{id}/chat", projectId)
                        .with(user(principal(Role.ADMIN)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"agent\":\"DEVELOPER\",\"message\":\"explica el botón\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("chat_not_ready"));
    }

    @Test
    void unknownProjectReturnsNotFound() throws Exception {
        when(chatService.list(projectId)).thenThrow(new ProjectNotFoundException());

        mockMvc.perform(get("/api/projects/{id}/chat", projectId).with(user(principal(Role.READONLY))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("project_not_found"));
    }

    @Test
    void blankMessageIsRejected() throws Exception {
        mockMvc.perform(post("/api/projects/{id}/chat", projectId)
                        .with(user(principal(Role.ADMIN)))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"agent\":\"ANALYST\",\"message\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("validation_error"));
    }

    private static UserPrincipal principal(Role role) {
        User user = User.create(
                UUID.randomUUID(),
                role.name().toLowerCase() + "@example.com",
                "Ana",
                "hash",
                role,
                UserStatus.ACTIVE,
                Instant.now());
        return new UserPrincipal(user);
    }
}
