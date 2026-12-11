package com.orquestador.scans;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class JGitRepositoryClonerTest {

    @Test
    void classifiesAuthenticationAndMissingBranchesWithoutKeepingTheGitMessage() {
        assertThat(JGitRepositoryCloner.errorCode(new RuntimeException("not authorized"))).isEqualTo("authentication_failed");
        assertThat(JGitRepositoryCloner.errorCode(new RuntimeException("Remote branch 'dev' not found"))).isEqualTo("branch_not_found");
        assertThat(JGitRepositoryCloner.errorCode(new RuntimeException("connection reset"))).isEqualTo("clone_failed");

        CloneFailedException failure = new CloneFailedException("authentication_failed");
        assertThat(failure.code()).isEqualTo("authentication_failed");
        assertThat(failure.getMessage()).doesNotContain("token");
    }
}
