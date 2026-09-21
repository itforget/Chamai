import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname))
  throw new Error("Somente Supabase local é permitido.");

const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

test("página inicial atualiza a conta mesmo após receber dados antigos", async ({
  page,
}) => {
  const email = `retorno-${randomUUID()}@example.com`;
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error || !data.user) throw error || new Error("Usuário não criado");

  try {
    const appOrigin = "http://localhost:3100";
    const guestResponse = await page.goto(appOrigin);
    if (!guestResponse) throw new Error("Página inicial indisponível");
    const guestHtml = await guestResponse.text();
    await page.goto(
      `${appOrigin}/auth/callback?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=email`,
    );
    await expect(
      page.getByRole("button", { name: /Abrir menu da conta de/ }),
    ).toBeVisible();

    let servedStalePage = false;
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (
        !servedStalePage &&
        request.isNavigationRequest() &&
        url.origin === appOrigin &&
        url.pathname === "/"
      ) {
        servedStalePage = true;
        await route.fulfill({
          body: guestHtml,
          contentType: "text/html; charset=utf-8",
        });
        return;
      }
      await route.continue();
    });
    await page.goto(appOrigin);
    expect(servedStalePage).toBe(true);
    await expect(
      page.getByRole("button", { name: /Abrir menu da conta de/ }),
    ).toBeVisible();
  } finally {
    const { error: deletionError } = await admin.auth.admin.deleteUser(
      data.user.id,
    );
    if (deletionError) throw deletionError;
  }
});
