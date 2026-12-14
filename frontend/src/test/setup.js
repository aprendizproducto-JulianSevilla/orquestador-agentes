/**
 * Vitest setup loaded before the frontend component tests.
 * It registers the testing-library cleanup and jest-dom matchers.
 */
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

afterEach(() => {
  cleanup();
});
