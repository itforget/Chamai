import { test, expect } from "@playwright/test";

test("páginas públicas explicam localização e assinatura", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/privacidade");
  await expect(
    page.getByRole("heading", { name: "Política de Privacidade", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/suas coordenadas no agendamento/)).toBeVisible();
  await page
    .getByRole("link", { name: "Termos de Uso", exact: true })
    .first()
    .click();
  await expect(page.getByText(/R\$ 80 por mês/)).toBeVisible();
  await page
    .getByRole("link", { name: "Exclusão de dados", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Exclusão de dados da conta" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("heading", { name: "Exclusão de dados da conta" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("rotas internas rejeitam acesso sem autorização", async ({ request }) => {
  expect((await request.post("/api/internal/notifications")).status()).toBe(
    401,
  );
  expect((await request.post("/api/plano/assinar")).status()).toBe(401);
});
