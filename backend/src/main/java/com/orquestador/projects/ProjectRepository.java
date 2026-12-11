package com.orquestador.projects;

import java.util.List;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ProjectRepository extends MongoRepository<Project, UUID> {

    List<Project> findAllByOrderByCreatedAtDesc();
}
