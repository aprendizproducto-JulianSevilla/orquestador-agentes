package com.orquestador.common.web;

import jakarta.servlet.http.HttpServletRequest;

public final class ClientAddress {

    private ClientAddress() {
    }

    public static String from(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        String address = request.getRemoteAddr();
        if (address == null || address.isBlank()) {
            return null;
        }
        return address.length() <= 64 ? address : address.substring(0, 64);
    }
}
