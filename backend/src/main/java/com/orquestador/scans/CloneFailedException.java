package com.orquestador.scans;

public class CloneFailedException extends RuntimeException {

    private final String code;

    public CloneFailedException(String code) {
        super(code);
        this.code = code;
    }

    public String code() {
        return code;
    }
}
