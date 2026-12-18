/**
 * Configuración de Vitest cargada antes de las pruebas de componentes del frontend.
 * Registra el cleanup de testing-library y los matchers de jest-dom.
 */
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

afterEach(() => {
  cleanup();
});
