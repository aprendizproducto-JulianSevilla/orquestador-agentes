package com.orquestador.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AuditServiceTest {

    @Mock
    private AuditRepository auditRepository;

    @Test
    void storesTheActorAndAShortDetail() {
        AuditService service = new AuditService(auditRepository);
        UUID actorId = UUID.randomUUID();

        service.record(actorId, AuditActions.LOGIN_SUCCESS, "session", actorId.toString(), "password", "127.0.0.1");

        ArgumentCaptor<AuditEvent> captor = ArgumentCaptor.forClass(AuditEvent.class);
        verify(auditRepository).save(captor.capture());
        AuditEvent event = captor.getValue();
        assertThat(event.getActorId()).isEqualTo(actorId);
        assertThat(event.getAction()).isEqualTo(AuditActions.LOGIN_SUCCESS);
        assertThat(event.getDetail()).isEqualTo("password");
        assertThat(event.getIpAddress()).isEqualTo("127.0.0.1");
        assertThat(event.getCreatedAt()).isNotNull();
    }

    @Test
    void dropsADetailThatCouldBeASecret() {
        AuditService service = new AuditService(auditRepository);
        String secret = "ghp_" + "a".repeat(80);

        service.record(null, AuditActions.LOGIN_FAILURE, "session", null, secret, null);

        ArgumentCaptor<AuditEvent> captor = ArgumentCaptor.forClass(AuditEvent.class);
        verify(auditRepository).save(captor.capture());
        assertThat(captor.getValue().getDetail()).isEqualTo("rejected_detail");
        assertThat(captor.getValue().getDetail()).doesNotContain("ghp_");
        verify(auditRepository).save(any(AuditEvent.class));
    }
}
