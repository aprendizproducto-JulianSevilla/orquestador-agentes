package com.orquestador.chat;

public class Citation {

    private String path;

    private int line;

    protected Citation() {
    }

    public Citation(String path, int line) {
        this.path = path;
        this.line = line;
    }

    public String getPath() {
        return path;
    }

    public int getLine() {
        return line;
    }
}
