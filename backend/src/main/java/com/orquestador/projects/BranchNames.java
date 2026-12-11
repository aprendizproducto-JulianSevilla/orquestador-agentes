package com.orquestador.projects;

import java.util.regex.Pattern;

public final class BranchNames {

    private static final Pattern ALLOWED = Pattern.compile("[A-Za-z0-9._/-]+");

    private BranchNames() {
    }

    public static String normalize(String branch) {
        if (branch == null || branch.isBlank()) {
            throw new InvalidRepositoryException("La rama es obligatoria.");
        }
        String value = branch.trim();
        if (value.length() > 250
                || value.startsWith("/")
                || value.endsWith("/")
                || value.startsWith("-")
                || value.contains("..")
                || value.contains("//")
                || !ALLOWED.matcher(value).matches()) {
            throw new InvalidRepositoryException("La rama no es válida.");
        }
        return value;
    }
}
