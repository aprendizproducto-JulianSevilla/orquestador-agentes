package com.orquestador.scans;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
public class InterruptedScanRecovery implements ApplicationRunner {

    private final ScanService scanService;

    public InterruptedScanRecovery(ScanService scanService) {
        this.scanService = scanService;
    }

    @Override
    public void run(ApplicationArguments args) {
        scanService.markInterruptedScans();
    }
}
