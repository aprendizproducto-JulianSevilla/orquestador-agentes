package com.orquestador.auth;

/**
 * Email/password login failed. The HTTP response uses one message for every cause.
 */
public class AuthRejectedException extends RuntimeException {

    public AuthRejectedException() {
        super("authentication_failed");
    }
}
