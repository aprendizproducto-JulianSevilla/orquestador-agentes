package com.orquestador.chat;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class MockLlmClientTest {

    private final MockLlmClient client = new MockLlmClient();

    @Test
    void citesARealPathOnLineOneWhenTheQuestionMentionsIt() {
        LlmReply reply = client.complete(new LlmRequest(
                AgentRole.ANALYST,
                "¿Qué hace App?",
                List.of("README.md", "src/App.java", "src/Other.java"),
                List.of()));

        assertThat(reply.citations()).extracting(Citation::getPath).containsExactly("src/App.java");
        assertThat(reply.citations()).extracting(Citation::getLine).containsExactly(1);
        assertThat(reply.content()).contains("src/App.java:1");
        assertThat(reply.content()).doesNotContain("README.md");
    }

    @Test
    void fallsBackToTheFirstPathsWhenNothingMatches() {
        LlmReply reply = client.complete(new LlmRequest(
                AgentRole.QA,
                "hola",
                List.of("a.txt", "b.txt", "c.txt", "d.txt"),
                List.of()));

        assertThat(reply.citations()).extracting(Citation::getPath).containsExactly("a.txt", "b.txt", "c.txt");
        assertThat(reply.citations()).allMatch(citation -> citation.getLine() == 1);
    }

    @Test
    void refusesToInventAPathWhenTheScanIsEmpty() {
        LlmReply reply = client.complete(new LlmRequest(AgentRole.ANALYST, "explica el login", List.of(), List.of()));

        assertThat(reply.citations()).isEmpty();
        assertThat(reply.content()).contains("no hay archivos leídos");
        assertThat(reply.content()).doesNotContain(".java");
    }

    @Test
    void developerReplyDoesNotWriteToMain() {
        LlmReply reply = client.complete(new LlmRequest(
                AgentRole.DEVELOPER,
                "cambia el botón",
                List.of("src/App.java"),
                List.of(new LlmRequest.PriorMessage("USER", "antes"))));

        assertThat(reply.content()).contains("No escribo en main.");
        assertThat(reply.content()).contains("Sigo la conversación anterior.");
        assertThat(reply.content()).doesNotContain("antes");
    }
}
