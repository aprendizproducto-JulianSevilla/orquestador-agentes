package com.orquestador.auth;

import com.orquestador.auth.dto.CsrfResponse;
import com.orquestador.auth.dto.CurrentUserResponse;
import com.orquestador.auth.dto.LoginRequest;
import com.orquestador.auth.dto.ProvidersResponse;
import com.orquestador.users.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Auth", description = "Inicio de sesión y sesión actual")
public class AuthController {

    private final AuthService authService;
    private final ObjectProvider<ClientRegistrationRepository> githubClients;

    public AuthController(AuthService authService, ObjectProvider<ClientRegistrationRepository> githubClients) {
        this.authService = authService;
        this.githubClients = githubClients;
    }

    @PostMapping("/login")
    @Operation(summary = "Inicia sesión con correo y contraseña")
    public CurrentUserResponse login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        return authService.login(request, httpRequest, httpResponse);
    }

    @GetMapping("/me")
    @Operation(summary = "Devuelve la persona autenticada")
    public CurrentUserResponse me(@AuthenticationPrincipal UserPrincipal principal) {
        return CurrentUserResponse.from(principal);
    }

    @GetMapping("/csrf")
    @Operation(summary = "Entrega la cookie de verificación para el navegador")
    public CsrfResponse csrf(CsrfToken token) {
        return new CsrfResponse(token.getHeaderName(), token.getParameterName());
    }

    @GetMapping("/providers")
    @Operation(summary = "Indica si el inicio de sesión con GitHub está configurado")
    public ProvidersResponse providers() {
        return new ProvidersResponse(githubClients.getIfAvailable() != null);
    }
}
