package com.orquestador.common.web;

import com.orquestador.auth.AuthRejectedException;
import com.orquestador.chat.ChatNotReadyException;
import com.orquestador.crypto.TokenKeyMissingException;
import com.orquestador.projects.InvalidRepositoryException;
import com.orquestador.projects.ProjectNotFoundException;
import com.orquestador.scans.ScanInProgressException;
import com.orquestador.scans.ScanNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    private final ProblemResponses problems;

    public GlobalExceptionHandler(ProblemResponses problems) {
        this.problems = problems;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ProblemDetail> validation(MethodArgumentNotValidException exception, HttpServletRequest request) {
        ProblemDetail problem = problems.of(
                HttpStatus.BAD_REQUEST,
                "La solicitud no es válida",
                "Revisa los campos e inténtalo de nuevo.",
                "validation_error",
                request);
        List<Map<String, String>> errors = exception.getBindingResult().getFieldErrors().stream()
                .map(error -> Map.of(
                        "field", error.getField(),
                        "message", error.getDefaultMessage() == null ? "Valor no válido." : error.getDefaultMessage()))
                .toList();
        problem.setProperty("errors", errors);
        return problem(HttpStatus.BAD_REQUEST, problem);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ProblemDetail> unreadable(HttpServletRequest request) {
        return problem(HttpStatus.BAD_REQUEST, problems.of(
                HttpStatus.BAD_REQUEST,
                "La solicitud no es válida",
                "El cuerpo de la solicitud no es JSON válido.",
                "invalid_json",
                request));
    }

    @ExceptionHandler(InvalidRepositoryException.class)
    public ResponseEntity<ProblemDetail> invalidRepository(InvalidRepositoryException exception, HttpServletRequest request) {
        return problem(HttpStatus.BAD_REQUEST, problems.of(
                HttpStatus.BAD_REQUEST,
                "Repositorio no válido",
                exception.getMessage(),
                "invalid_repository",
                request));
    }

    @ExceptionHandler(ProjectNotFoundException.class)
    public ResponseEntity<ProblemDetail> projectNotFound(HttpServletRequest request) {
        return problem(HttpStatus.NOT_FOUND, problems.of(
                HttpStatus.NOT_FOUND,
                "No encontrado",
                "No encontramos ese proyecto.",
                "project_not_found",
                request));
    }

    @ExceptionHandler(ScanNotFoundException.class)
    public ResponseEntity<ProblemDetail> scanNotFound(HttpServletRequest request) {
        return problem(HttpStatus.NOT_FOUND, problems.of(
                HttpStatus.NOT_FOUND,
                "No encontrado",
                "No encontramos ese escaneo.",
                "scan_not_found",
                request));
    }

    @ExceptionHandler(ScanInProgressException.class)
    public ResponseEntity<ProblemDetail> scanInProgress(HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, problems.of(
                HttpStatus.CONFLICT,
                "Escaneo en curso",
                "Ya hay un escaneo en curso para este proyecto.",
                "scan_in_progress",
                request));
    }

    @ExceptionHandler(ChatNotReadyException.class)
    public ResponseEntity<ProblemDetail> chatNotReady(HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, problems.of(
                HttpStatus.CONFLICT,
                "Escaneo pendiente",
                "El chat se habilita cuando el escaneo esté listo.",
                "chat_not_ready",
                request));
    }

    @ExceptionHandler(TokenKeyMissingException.class)
    public ResponseEntity<ProblemDetail> tokenKeyMissing(HttpServletRequest request) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, problems.of(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Configuración incompleta",
                "El servidor no está listo para guardar tokens.",
                "token_key_missing",
                request));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ProblemDetail> forbidden(AccessDeniedException exception, HttpServletRequest request) {
        if (exception instanceof CsrfException) {
            return problem(HttpStatus.FORBIDDEN, problems.of(
                    HttpStatus.FORBIDDEN,
                    "Solicitud rechazada",
                    "La solicitud no incluye la verificación de seguridad. Recarga la página e inténtalo de nuevo.",
                    "csrf",
                    request));
        }
        return problem(HttpStatus.FORBIDDEN, problems.of(
                HttpStatus.FORBIDDEN,
                "No autorizado",
                "No tienes permiso para esta acción.",
                "forbidden",
                request));
    }

    @ExceptionHandler(AuthRejectedException.class)
    public ResponseEntity<ProblemDetail> authenticationFailed(HttpServletRequest request) {
        return problem(HttpStatus.UNAUTHORIZED, problems.of(
                HttpStatus.UNAUTHORIZED,
                "No se pudo iniciar sesión",
                "Correo o contraseña incorrectos, o la cuenta no está activa.",
                "authentication_failed",
                request));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ProblemDetail> unexpected(Exception exception, HttpServletRequest request) {
        log.error("Unhandled error on {}", request.getRequestURI(), exception);
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, problems.of(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "Error interno",
                "Ocurrió un error interno.",
                "internal_error",
                request));
    }

    private ResponseEntity<ProblemDetail> problem(HttpStatus status, ProblemDetail problem) {
        return ResponseEntity.status(status)
                .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(problem);
    }
}
