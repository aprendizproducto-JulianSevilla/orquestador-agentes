import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { CiCdSettingsPage } from "./CiCdSettingsPage.jsx";

describe("CiCdSettingsPage", () => {
  it("stores webhook and PR blocking preferences locally", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CiCdSettingsPage />
      </MemoryRouter>,
    );
    await user.type(screen.getByLabelText("URL del webhook"), "https://example.com/hook");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Guardar preferencias" }));
    expect(await screen.findByText(/guardadas en este navegador/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("orquestador_cicd"))).toEqual({
      webhookUrl: "https://example.com/hook",
      blockPr: true,
    });
  });
});