package com.orquestador.projects;

import com.orquestador.common.web.ClientAddress;
import com.orquestador.projects.dto.ConnectProjectRequest;
import com.orquestador.projects.dto.ProjectResponse;
import com.orquestador.users.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects")
@Tag(name = "Projects", description = "Repositorios de GitHub conectados")
public class ProjectController {

    private final ProjectService projectService;

    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Conecta un repositorio de GitHub")
    public ProjectResponse connect(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ConnectProjectRequest request,
            HttpServletRequest httpRequest) {
        return projectService.connect(principal, request, ClientAddress.from(httpRequest));
    }

    @GetMapping
    @Operation(summary = "Lista los repositorios conectados")
    public List<ProjectResponse> list() {
        return projectService.list();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Elimina un repositorio conectado, sus escaneos y su chat")
    public void delete(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID id,
            HttpServletRequest httpRequest) {
        projectService.delete(principal, id, ClientAddress.from(httpRequest));
    }
}
