package com.orquestador.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
public class AdminSeedRunner implements ApplicationRunner {

    private final AdminSeedService adminSeedService;

    public AdminSeedRunner(AdminSeedService adminSeedService) {
        this.adminSeedService = adminSeedService;
    }

    @Override
    public void run(ApplicationArguments args) {
        adminSeedService.seedIfConfigured();
    }
}
