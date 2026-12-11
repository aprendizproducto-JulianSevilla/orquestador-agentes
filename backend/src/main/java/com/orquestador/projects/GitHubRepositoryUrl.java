package com.orquestador.projects;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class GitHubRepositoryUrl {

    private static final Pattern URL = Pattern.compile(
            "^https://github\\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\\.git)?/?$");

    private final String owner;
    private final String name;
    private final String normalized;

    private GitHubRepositoryUrl(String owner, String name, String normalized) {
        this.owner = owner;
        this.name = name;
        this.normalized = normalized;
    }

    public static GitHubRepositoryUrl parse(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidRepositoryException("La URL del repositorio es obligatoria.");
        }
        String value = raw.trim();
        if (value.contains("@") || value.contains("?") || value.contains("#") || value.contains("\\")) {
            throw new InvalidRepositoryException("La URL del repositorio no es válida.");
        }
        Matcher matcher = URL.matcher(value);
        if (!matcher.matches() || !isSegment(matcher.group(1)) || !isSegment(matcher.group(2))) {
            throw new InvalidRepositoryException(
                    "Usa una URL https de GitHub, como https://github.com/propietario/repo.");
        }
        String owner = matcher.group(1);
        String name = matcher.group(2);
        return new GitHubRepositoryUrl(owner, name, "https://github.com/" + owner + "/" + name);
    }

    public String owner() {
        return owner;
    }

    public String name() {
        return name;
    }

    public String normalized() {
        return normalized;
    }

    private static boolean isSegment(String value) {
        return !value.equals(".") && !value.equals("..") && !value.contains("..");
    }
}
