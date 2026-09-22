import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname))
  throw new Error("Somente banco local é permitido.");
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const suffix = randomUUID().slice(0, 8);
const password = randomUUID() + "Aa1!";
const customerEmail = "customer-" + suffix + "@example.com";
const professionalEmail = "professional-" + suffix + "@example.com";
const serviceTitle = "Serviço e2e " + suffix;
const professionalName = "Profissional e2e " + suffix;
const createdUsers: string[] = [];
let professionalId: string;
let serviceId: string;
let customer: SupabaseClient;
let tomorrow: string;

async function rpc(
  client: SupabaseClient,
  name: string,
  params: Record<string, unknown>,
) {
  const { data, error } = await client.rpc(name, params);
  if (error) throw new Error(name + ": " + error.message);
  return data;
}
test.beforeAll(async () => {
  for (const email of [customerEmail, professionalEmail]) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: "Pessoa Teste" },
    });
    if (error || !data.user) throw error || new Error("Usuário não criado");
    createdUsers.push(data.user.id);
  }
  customer = createClient(url, key, { auth: { persistSession: false } });
  const professional = createClient(url, key, {
    auth: { persistSession: false },
  });
  for (const [client, email] of [
    [customer, customerEmail],
    [professional, professionalEmail],
  ] as const) {
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }
  professionalId = await rpc(professional, "save_professional_profile", {
    p_first_name: "Pessoa",
    p_last_name: "Teste",
    p_birth_date: "1990-01-01",
    p_phone: "61988887777",
    p_name: professionalName,
  });
  serviceId = await rpc(professional, "save_professional_service", {
    p_service_id: null,
    p_service_type: "eletricista",
    p_title: serviceTitle,
    p_description:
      "Serviço fictício para verificação automatizada do agendamento.",
    p_price: 8000,
    p_duration: 30,
    p_neighborhoods: ["Plano Piloto"],
  });
  await rpc(professional, "set_schedule", {
    p_windows: Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      start_minute: 480,
      end_minute: 1080,
    })),
  });
  await rpc(customer, "save_customer_profile", {
    p_first_name: "Pessoa",
    p_last_name: "Teste",
    p_birth_date: "1992-04-15",
    p_phone: "61999998888",
  });
  await rpc(customer, "save_customer_address", {
    p_label: "Casa de teste",
    p_address: "SQN 100 Bloco A apartamento 101",
    p_neighborhood: "Plano Piloto",
    p_latitude: -15.793889,
    p_longitude: -47.882778,
    p_notes: "",
  });
  tomorrow = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + 86400000));
});

test.afterAll(async () => {
  // Remove exclusivamente registros pertencentes aos UUIDs criados por esta execução.
  if (createdUsers.length) {
    const { error } = await admin
      .from("bookings")
      .delete()
      .in("customer_id", createdUsers);
    if (error) throw error;
    if (professionalId) {
      const { error: proError } = await admin
        .from("professionals")
        .delete()
        .eq("id", professionalId);
      if (proError) throw proError;
    }
    for (const id of createdUsers) {
      const { error: userError } = await admin.auth.admin.deleteUser(id);
      if (userError) throw userError;
    }
  }
});

async function login(page: Page, email: string) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Entrar na conta", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("E-mail", { exact: true }).fill(email);
  await dialog.locator('input[name="password"]').fill(password);
  await dialog.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function professionalBookings(page: Page) {
  await login(page, professionalEmail);
  await page.goto("/?view=professional");
  await page.getByRole("tab", { name: "Agendamentos", exact: true }).click();
}

test("cliente agenda, profissional confirma e cancela, cliente vê o motivo", async ({
  page,
  browser,
}) => {
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ version: 8, sources: {}, layers: [] }),
    }),
  );
  await login(page, customerEmail);
  await page.goto(
    "/?" +
      new URLSearchParams({
        q: serviceTitle,
        day: tomorrow,
        neighborhood: "Plano Piloto",
      }),
  );
  const card = page.getByRole("article").filter({ hasText: professionalName });
  await expect(card).toBeVisible();
  await card
    .getByRole("button", {
      name: new RegExp("Agendar com " + professionalName),
    })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Usar Casa de teste", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Confirmar agendamento", exact: true })
    .click();
  await expect
    .poll(async () => {
      const { data } = await customer
        .from("bookings")
        .select("status")
        .eq("professional_id", professionalId);
      return data?.[0]?.status;
    })
    .toBe("pending");
  const context = await browser.newContext();
  try {
    const proPage = await context.newPage();
    await professionalBookings(proPage);
    const booking = proPage
      .getByRole("article")
      .filter({ hasText: serviceTitle });
    await expect(
      booking.getByRole("link", { name: "WhatsApp: (61) 99999-8888" }),
    ).toBeVisible();
    await booking
      .getByRole("button", { name: "Confirmar", exact: true })
      .click();
    await expect(
      booking.getByText("Confirmado", { exact: true }),
    ).toBeVisible();
    await booking
      .getByRole("button", { name: "Cancelar atendimento", exact: true })
      .click();
    const cancel = proPage.getByRole("dialog");
    await expect(
      cancel.getByRole("button", { name: "Sim, cancelar agendamento" }),
    ).toBeDisabled();
    await cancel
      .getByLabel("Motivo (obrigatório)")
      .fill("Imprevisto verificado no teste");
    await cancel
      .getByRole("button", { name: "Sim, cancelar agendamento" })
      .click();
    await expect(cancel).toBeHidden();
    await page.goto("/?view=bookings");
    await page.getByRole("tab", { name: "Histórico", exact: true }).click();
    await expect(
      page.getByText("Imprevisto verificado no teste", { exact: false }),
    ).toBeVisible();
    const { data: notices, error } = await admin
      .from("booking_notifications")
      .select("kind")
      .in(
        "booking_id",
        (
          await customer
            .from("bookings")
            .select("id")
            .eq("professional_id", professionalId)
        ).data!.map((b) => b.id),
      );
    expect(error).toBeNull();
    expect(notices?.map((n) => n.kind)).toEqual(
      expect.arrayContaining(["requested", "confirmed", "cancelled"]),
    );
  } finally {
    await context.close();
  }
});

test("profissional recusa pedido pelo celular e libera o horário", async ({
  page,
}) => {
  const id = await rpc(customer, "create_booking", {
    p_service_id: serviceId,
    p_starts_at: tomorrow + "T15:00:00-03:00",
    p_neighborhood: "Plano Piloto",
    p_customer_name: "Pessoa Teste",
    p_customer_phone: "61999998888",
    p_address: "SQN 100 Bloco A apartamento 101",
    p_notes: "",
    p_request_id: randomUUID(),
    p_location_latitude: null,
    p_location_longitude: null,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await professionalBookings(page);
  await page
    .getByRole("button", { name: "Recusar pedido", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "Sim, recusar pedido" }),
  ).toBeDisabled();
  await dialog
    .getByLabel("Motivo (obrigatório)")
    .fill("Fora da disponibilidade");
  await dialog.getByRole("button", { name: "Sim, recusar pedido" }).click();
  await expect(dialog).toBeHidden();
  const { data } = await customer
    .from("bookings")
    .select("status,cancellation_reason")
    .eq("id", id)
    .single();
  expect(data).toEqual({
    status: "cancelled",
    cancellation_reason: "Fora da disponibilidade",
  });
  expect(
    (await admin.from("busy_intervals").select("id").eq("booking_id", id)).data,
  ).toEqual([]);
});
