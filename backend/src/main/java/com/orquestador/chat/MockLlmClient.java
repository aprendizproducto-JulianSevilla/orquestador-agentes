package com.orquestador.chat;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Component;

@Component
public class MockLlmClient implements LlmClient {

    static final int MAX_CITATIONS = 3;
    static final int LINE = 1;

    @Override
    public LlmReply complete(LlmRequest request) {
        List<String> chosen = selectPaths(request.paths(), request.message());
        if (chosen.isEmpty()) {
            return new LlmReply(emptyReply(request.agent(), request.history()), List.of());
        }
        List<Citation> citations = chosen.stream().map(path -> new Citation(path, LINE)).toList();
        return new LlmReply(reply(request.agent(), request.message(), citations, request.history()), citations);
    }

    static List<String> selectPaths(List<String> paths, String message) {
        if (paths == null || paths.isEmpty()) {
            return List.of();
        }
        List<String> tokens = tokens(message);
        List<String> matched = paths.stream()
                .filter(path -> tokens.stream().anyMatch(token -> path.toLowerCase(Locale.ROOT).contains(token)))
                .limit(MAX_CITATIONS)
                .toList();
        if (!matched.isEmpty()) {
            return matched;
        }
        return paths.stream().limit(MAX_CITATIONS).toList();
    }

    private static List<String> tokens(String message) {
        if (message == null || message.isBlank()) {
            return List.of();
        }
        List<String> tokens = new ArrayList<>();
        for (String part : message.toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{N}]+")) {
            if (part.length() >= 3) {
                tokens.add(part);
            }
        }
        return tokens;
    }

    private static String reply(AgentRole agent, String message, List<Citation> citations, List<LlmRequest.PriorMessage> history) {
        String quoted = shorten(message);
        String cited = citations.stream()
                .map(citation -> citation.getPath() + ":" + citation.getLine())
                .reduce((left, right) -> left + ", " + right)
                .orElse("");
        String text = switch (agent) {
            case ANALYST -> "Como analista, sobre «" + quoted + "», revisaría " + cited + ".";
            case DEVELOPER -> "Como desarrollador, «" + quoted + "» se puede mirar en " + cited + ". No escribo en main.";
            case QA -> "Como QA, el caso de «" + quoted + "» parte de " + cited + ".";
        };
        if (history != null && !history.isEmpty()) {
            return text + " Sigo la conversación anterior.";
        }
        return text;
    }

    private static String emptyReply(AgentRole agent, List<LlmRequest.PriorMessage> history) {
        String text = switch (agent) {
            case ANALYST -> "Como analista, no hay archivos leídos en el escaneo, así que no puedo citar código.";
            case DEVELOPER -> "Como desarrollador, no hay archivos leídos en el escaneo, así que no puedo citar código. No escribo en main.";
            case QA -> "Como QA, no hay archivos leídos en el escaneo, así que no puedo citar código.";
        };
        if (history != null && !history.isEmpty()) {
            return text + " Sigo la conversación anterior.";
        }
        return text;
    }

    private static String shorten(String message) {
        String value = message == null ? "" : message.trim().replaceAll("\\s+", " ");
        return value.length() <= 180 ? value : value.substring(0, 180);
    }
}
