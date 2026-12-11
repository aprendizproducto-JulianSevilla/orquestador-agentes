package com.orquestador.config;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.auth.GitHubLoginFailureHandler;
import com.orquestador.auth.GitHubLoginSuccessHandler;
import com.orquestador.auth.GitHubOAuth2UserService;
import com.orquestador.common.web.ClientAddress;
import com.orquestador.common.web.CsrfCookieFilter;
import com.orquestador.common.web.ProblemResponses;
import com.orquestador.users.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            ProblemResponses problems,
            AuditService auditService,
            ObjectProvider<GitHubLoginSuccessHandler> githubSuccess,
            ObjectProvider<GitHubLoginFailureHandler> githubFailure,
            ObjectProvider<GitHubOAuth2UserService> githubUsers) throws Exception {
        http
                .csrf(csrf -> csrf
                        .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
                .addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(new ApiAuthenticationEntryPoint(problems))
                        .accessDeniedHandler(new ApiAccessDeniedHandler(problems)))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/auth/login", "/api/auth/csrf", "/api/auth/providers").permitAll()
                        .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers("/oauth2/**", "/login/oauth2/**").permitAll()
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().denyAll())
                .logout(logout -> logout
                        .logoutUrl("/api/auth/logout")
                        .addLogoutHandler((request, response, authentication) -> {
                            if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
                                auditService.record(
                                        principal.getId(),
                                        AuditActions.LOGOUT,
                                        "session",
                                        principal.getId().toString(),
                                        null,
                                        ClientAddress.from(request));
                            }
                        })
                        .logoutSuccessHandler((request, response, authentication) ->
                                response.setStatus(HttpServletResponse.SC_NO_CONTENT)));

        GitHubLoginSuccessHandler successHandler = githubSuccess.getIfAvailable();
        GitHubLoginFailureHandler failureHandler = githubFailure.getIfAvailable();
        GitHubOAuth2UserService userService = githubUsers.getIfAvailable();
        if (successHandler != null && failureHandler != null && userService != null) {
            http.oauth2Login(oauth -> oauth
                    .userInfoEndpoint(userInfo -> userInfo.userService(userService))
                    .successHandler(successHandler)
                    .failureHandler(failureHandler));
        }
        return http.build();
    }

    @Bean
    AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    private static final class ApiAuthenticationEntryPoint implements AuthenticationEntryPoint {

        private final ProblemResponses problems;

        private ApiAuthenticationEntryPoint(ProblemResponses problems) {
            this.problems = problems;
        }

        @Override
        public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException authException)
                throws IOException {
            ProblemDetail problem = problems.of(
                    HttpStatus.UNAUTHORIZED,
                    "Autenticación requerida",
                    "Inicia sesión para continuar.",
                    "unauthenticated",
                    request);
            problems.write(response, problem);
        }
    }

    private static final class ApiAccessDeniedHandler implements AccessDeniedHandler {

        private final ProblemResponses problems;

        private ApiAccessDeniedHandler(ProblemResponses problems) {
            this.problems = problems;
        }

        @Override
        public void handle(
                HttpServletRequest request,
                HttpServletResponse response,
                org.springframework.security.access.AccessDeniedException accessDeniedException) throws IOException {
            if (accessDeniedException instanceof CsrfException) {
                problems.write(response, problems.of(
                        HttpStatus.FORBIDDEN,
                        "Solicitud rechazada",
                        "La solicitud no incluye la verificación de seguridad. Recarga la página e inténtalo de nuevo.",
                        "csrf",
                        request));
                return;
            }
            problems.write(response, problems.of(
                    HttpStatus.FORBIDDEN,
                    "No autorizado",
                    "No tienes permiso para esta acción.",
                    "forbidden",
                    request));
        }
    }
}
