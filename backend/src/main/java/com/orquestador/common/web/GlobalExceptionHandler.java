package com.orquestador.common.web;

import com.orquestador.auth.AuthRejectedException;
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
