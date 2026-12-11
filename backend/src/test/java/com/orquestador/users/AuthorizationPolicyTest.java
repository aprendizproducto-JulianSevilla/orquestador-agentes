package com.orquestador.users;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class AuthorizationPolicyTest {

    @Test
    void administratorManagesAccessApprovalsAndChat() {
        assertThat(AuthorizationPolicy.canManageAccess(Role.ADMIN)).isTrue();
        assertThat(AuthorizationPolicy.canManageProjects(Role.ADMIN)).isTrue();
        assertThat(AuthorizationPolicy.canApproveChanges(Role.ADMIN)).isTrue();
        assertThat(AuthorizationPolicy.canUseChat(Role.ADMIN)).isTrue();
        assertThat(AuthorizationPolicy.canView(Role.ADMIN)).isTrue();
    }

    @Test
    void memberApprovesAndUsesChatWithoutManagingAccess() {
        assertThat(AuthorizationPolicy.canManageAccess(Role.MEMBER)).isFalse();
        assertThat(AuthorizationPolicy.canManageProjects(Role.MEMBER)).isFalse();
        assertThat(AuthorizationPolicy.canApproveChanges(Role.MEMBER)).isTrue();
        assertThat(AuthorizationPolicy.canUseChat(Role.MEMBER)).isTrue();
    }

    @Test
    void readOnlyCanViewAndCannotChangeAnything() {
        assertThat(AuthorizationPolicy.canView(Role.READONLY)).isTrue();
        assertThat(AuthorizationPolicy.canManageAccess(Role.READONLY)).isFalse();
        assertThat(AuthorizationPolicy.canManageProjects(Role.READONLY)).isFalse();
        assertThat(AuthorizationPolicy.canApproveChanges(Role.READONLY)).isFalse();
        assertThat(AuthorizationPolicy.canUseChat(Role.READONLY)).isFalse();
    }
}
