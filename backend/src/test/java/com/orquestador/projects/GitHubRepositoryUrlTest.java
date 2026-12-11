package com.orquestador.projects;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class GitHubRepositoryUrlTest {

    @Test
    void acceptsAGithubHttpsUrlAndDropsTheGitSuffix() {
        GitHubRepositoryUrl repository = GitHubRepositoryUrl.parse("https://github.com/Acme/Widget.git");

        assertThat(repository.owner()).isEqualTo("Acme");
        assertThat(repository.name()).isEqualTo("Widget");
        assertThat(repository.normalized()).isEqualTo("https://github.com/Acme/Widget");
    }

    @Test
    void acceptsATrailingSlash() {
        GitHubRepositoryUrl repository = GitHubRepositoryUrl.parse(" https://github.com/acme/widget/ ");

        assertThat(repository.normalized()).isEqualTo("https://github.com/acme/widget");
    }

    @Test
    void rejectsOtherHostsCredentialsAndExtraPaths() {
        assertThatThrownBy(() -> GitHubRepositoryUrl.parse("http://github.com/acme/widget"))
                .isInstanceOf(InvalidRepositoryException.class);
        assertThatThrownBy(() -> GitHubRepositoryUrl.parse("https://gitlab.com/acme/widget"))
                .isInstanceOf(InvalidRepositoryException.class);
        assertThatThrownBy(() -> GitHubRepositoryUrl.parse("https://user:token@github.com/acme/widget"))
                .isInstanceOf(InvalidRepositoryException.class);
        assertThatThrownBy(() -> GitHubRepositoryUrl.parse("git@github.com:acme/widget.git"))
                .isInstanceOf(InvalidRepositoryException.class);
        assertThatThrownBy(() -> GitHubRepositoryUrl.parse("https://github.com/acme/widget/tree/main"))
                .isInstanceOf(InvalidRepositoryException.class);
    }

    @Test
    void acceptsABranchWithASlashAndRejectsTraversal() {
        assertThat(BranchNames.normalize("feature/login")).isEqualTo("feature/login");
        assertThatThrownBy(() -> BranchNames.normalize("feature/../main"))
                .isInstanceOf(InvalidRepositoryException.class);
        assertThatThrownBy(() -> BranchNames.normalize("-main"))
                .isInstanceOf(InvalidRepositoryException.class);
        assertThatThrownBy(() -> BranchNames.normalize("feature//login"))
                .isInstanceOf(InvalidRepositoryException.class);
    }
}
