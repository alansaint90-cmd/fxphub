import { expect, it } from "vitest";
import { GET, POST } from "../src/app/api/lead-capture/forms/[slug]/route";

it("retires legacy intake without reading or writing business records", async () => {
  for (const handler of [GET, POST]) {
    const response = await handler();
    expect(response.status).toBe(410);
    expect(await response.json()).toMatchObject({ error: "form_retired", formUrl: "/formulario/diagnostico-smart-ia" });
  }
});
