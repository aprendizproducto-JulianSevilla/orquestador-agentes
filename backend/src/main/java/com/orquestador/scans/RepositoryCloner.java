package com.orquestador.scans;

import java.nio.file.Path;

public interface RepositoryCloner {

    void cloneInto(Path directory, String repositoryUrl, String branch, String token);
}
