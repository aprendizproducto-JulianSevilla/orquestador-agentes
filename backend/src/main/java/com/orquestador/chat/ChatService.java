package com.orquestador.chat;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.chat.dto.ChatMessageResponse;
import com.orquestador.chat.dto.PostChatRequest;
import com.orquestador.projects.ProjectNotFoundException;
import com.orquestador.projects.ProjectRepository;
import com.orquestador.scans.Scan;
import com.orquestador.scans.ScanRepository;
import com.orquestador.scans.ScanStatus;
import com.orquestador.users.AuthorizationPolicy;
import com.orquestador.users.UserPrincipal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

@Service
public class ChatService {

    private static final int HISTORY_LIMIT = 10;

    private final ProjectRepository projectRepository;
    private final ScanRepository scanRepository;
    private final ChatRepository chatRepository;
    private final LlmClient llmClient;
    private final AuditService auditService;

    public ChatService(
            ProjectRepository projectRepository,
            ScanRepository scanRepository,
            ChatRepository chatRepository,
            LlmClient llmClient,
            AuditService auditService) {
        this.projectRepository = projectRepository;
        this.scanRepository = scanRepository;
        this.chatRepository = chatRepository;
        this.llmClient = llmClient;
        this.auditService = auditService;
    }

    public List<ChatMessageResponse> list(UUID projectId) {
        if (!projectRepository.existsById(projectId)) {
            throw new ProjectNotFoundException();
        }
        return chatRepository.findByProjectIdOrderByCreatedAtAsc(projectId).stream()
                .map(ChatMessageResponse::from)
                .toList();
    }

    public ChatMessageResponse post(UserPrincipal principal, UUID projectId, PostChatRequest request, String ipAddress) {
        requireWriter(principal);
        if (!projectRepository.existsById(projectId)) {
            throw new ProjectNotFoundException();
        }
        Scan scan = scanRepository.findFirstByProjectIdOrderByStartedAtDesc(projectId)
                .filter(candidate -> candidate.getStatus() == ScanStatus.COMPLETED)
                .orElseThrow(ChatNotReadyException::new);
        List<ChatMessage> prior = chatRepository.findByProjectIdOrderByCreatedAtAsc(projectId);
        Instant now = Instant.now();
        ChatMessage userMessage = ChatMessage.user(
                UUID.randomUUID(),
                projectId,
                request.agent(),
                request.message(),
                principal.getId(),
                now);
        chatRepository.save(userMessage);
        LlmReply reply = llmClient.complete(new LlmRequest(
                request.agent(),
                request.message(),
                scan.getPaths(),
                recentHistory(prior)));
        List<Citation> citations = acceptedCitations(scan.getPaths(), reply.citations());
        ChatMessage assistant = ChatMessage.assistant(
                UUID.randomUUID(),
                projectId,
                request.agent(),
                reply.content(),
                citations,
                now.plusMillis(1));
        chatRepository.save(assistant);
        auditService.record(
                principal.getId(),
                AuditActions.CHAT_MESSAGE,
                "chat",
                projectId.toString(),
                "agent=" + request.agent().name(),
                ipAddress);
        return ChatMessageResponse.from(assistant);
    }

    public void discardProject(UUID projectId) {
        chatRepository.deleteByProjectId(projectId);
    }

    private static List<LlmRequest.PriorMessage> recentHistory(List<ChatMessage> prior) {
        int from = Math.max(0, prior.size() - HISTORY_LIMIT);
        List<LlmRequest.PriorMessage> history = new ArrayList<>();
        for (ChatMessage message : prior.subList(from, prior.size())) {
            history.add(new LlmRequest.PriorMessage(message.getRole().name(), message.getContent()));
        }
        return history;
    }

    private static List<Citation> acceptedCitations(List<String> paths, List<Citation> citations) {
        Set<String> allowed = new HashSet<>(paths);
        if (citations == null || citations.isEmpty()) {
            return List.of();
        }
        List<Citation> accepted = new ArrayList<>();
        for (Citation citation : citations) {
            if (citation.getPath() != null && allowed.contains(citation.getPath()) && citation.getLine() == 1) {
                accepted.add(new Citation(citation.getPath(), 1));
            }
        }
        return accepted;
    }

    private static void requireWriter(UserPrincipal principal) {
        if (principal == null || !AuthorizationPolicy.canUseChat(principal.getRole())) {
            throw new AccessDeniedException("forbidden");
        }
    }
}
