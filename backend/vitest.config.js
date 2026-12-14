import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    hookTimeout: 180000,
    testTimeout: 30000,
    env: {
      ORQUESTADOR_SKIP_DOTENV: "1",
    },
  },
});
