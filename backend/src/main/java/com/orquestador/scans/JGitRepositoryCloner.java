package com.orquestador.scans;

import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import org.eclipse.jgit.api.CloneCommand;
import org.eclipse.jgit.api.Git;
import org.eclipse.jgit.api.errors.GitAPIException;
import org.eclipse.jgit.transport.UsernamePasswordCredentialsProvider;
import org.springframework.stereotype.Component;

@Component
public class JGitRepositoryCloner implements RepositoryCloner {

    private static final int CLONE_TIMEOUT_SECONDS = 120;

    @Override
    public void cloneInto(Path directory, String repositoryUrl, String branch, String token) {
        String ref = "refs/heads/" + branch;
        CloneCommand command = Git.cloneRepository()
                .setURI(repositoryUrl)
                .setDirectory(directory.toFile())
                .setBranch(ref)
                .setBranchesToClone(List.of(ref))
                .setDepth(1)
                .setCloneSubmodules(false);
        command.setTimeout(CLONE_TIMEOUT_SECONDS);
        if (token != null && !token.isBlank()) {
            command.setCredentialsProvider(new UsernamePasswordCredentialsProvider("x-access-token", token));
        }
        Git git = null;
        try {
            git = command.call();
        } catch (GitAPIException exception) {
            throw new CloneFailedException(errorCode(exception));
        } finally {
            if (git != null) {
                git.close();
            }
        }
    }

    static String errorCode(Throwable error) {
        Throwable current = error;
        for (int depth = 0; current != null && depth < 5; depth++) {
            String message = current.getMessage() == null ? "" : current.getMessage().toLowerCase(Locale.ROOT);
            if (message.contains("not authorized")
                    || message.contains("authentication")
                    || message.contains("401")
                    || message.contains("403")) {
                return "authentication_failed";
            }
            if ((message.contains("branch") || message.contains("ref")) && message.contains("not found")) {
                return "branch_not_found";
            }
            Throwable next = current.getCause();
            current = next == current ? null : next;
        }
        return "clone_failed";
    }
}
