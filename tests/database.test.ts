import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const professionalUser = "11111111-1111-4111-8111-111111111111";
const customerUser = "22222222-2222-4222-8222-222222222222";
let db: PGlite;
let professionalId: string;
let serviceId: string;

function nextMondayAtTen(): string {
  const date = new Date();
  date.setUTCHours(13, 0, 0, 0); // 10h em Brasília (UTC-3)
  const days = (8 - date.getUTCDay()) % 7 || 7;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}

beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist, pgcrypto } });
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema auth;
    create schema cron;
    create schema extensions;
    create extension pgcrypto with schema extensions;
    -- PGlite não inclui supabase_vault. Esta fixture reproduz sua interface
    -- com pgcrypto; o Vault real é validado separadamente nos containers.
    create schema vault;
    create table vault.test_encryption_key as
      select encode(extensions.gen_random_bytes(32), 'hex') as value;
    create table vault.secrets (
      id uuid primary key default gen_random_uuid(),
      secret text not null,
      name text unique,
      description text
    );
    create view vault.decrypted_secrets as
      select id, name, description,
        extensions.pgp_sym_decrypt(decode(secret, 'base64'),
          (select value from vault.test_encryption_key)) as decrypted_secret
      from vault.secrets;
    create function vault.create_secret(
      new_secret text, new_name text default null,
      new_description text default null, new_key_id uuid default null
    ) returns uuid language plpgsql as $$
    declare result uuid;
    begin
      insert into vault.secrets(secret, name, description)
      values (encode(extensions.pgp_sym_encrypt(new_secret,
        (select value from vault.test_encryption_key), 'cipher-algo=aes256'), 'base64'),
        new_name, new_description) returning id into result;
      return result;
    end;
    $$;
    create function vault.update_secret(
      secret_id uuid, new_secret text default null, new_name text default null,
      new_description text default null, new_key_id uuid default null
    ) returns void language plpgsql as $$
    begin
      update vault.secrets set
        secret = case when new_secret is null then secret else
          encode(extensions.pgp_sym_encrypt(new_secret,
            (select value from vault.test_encryption_key), 'cipher-algo=aes256'), 'base64') end,
        name = coalesce(new_name, name), description = coalesce(new_description, description)
      where id = secret_id;
    end;
    $$;
    create schema storage;
    create table storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text not null,
      name text not null,
      owner_id text
    );
    create table auth.users (
      id uuid primary key,
      email text,
      raw_user_meta_data jsonb not null default '{}'::jsonb
    );
    insert into auth.users (id, email) values
      ('${professionalUser}', 'ana@example.com'),
      ('${customerUser}', 'cliente@example.com');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function cron.schedule(text, text, text) returns bigint language sql as
      $$ select 1::bigint $$;
  `);
  const migrationsDirectory = new URL(
    "../supabase/migrations/",
    import.meta.url,
  );
  const migrations = (await readdir(migrationsDirectory))
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const migration of migrations) {
    const sql = await readFile(new URL(migration, migrationsDirectory), "utf8");
    await db.exec(
      sql.replace(
        "create extension if not exists supabase_vault with schema vault;",
        "-- Interface Vault provida pela fixture PGlite acima.",
      ),
    );
  }
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
    professionalUser,
  ]);
  const registered = await db.query<{ save_professional_profile: string }>(`
    select public.save_professional_profile(
      'Ana', 'Teste', '1990-03-12', '61988887777', 'Ana de Teste'
    )
  `);
  professionalId = registered.rows[0].save_professional_profile;
  const service = await db.query<{ save_professional_service: string }>(`
    select public.save_professional_service(
      null, 'faxineira_diarista', 'Limpeza residencial de 4 horas',
      'Limpeza de manutenção para validar o fluxo transacional do aplicativo.',
      18000, 240, array['Plano Piloto', 'Água Quente']::text[]
    )
  `);
  serviceId = service.rows[0].save_professional_service;
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
    customerUser,
  ]);
  await db.query("select public.save_customer_profile($1, $2, $3::date, $4)", [
    "Cliente",
    "Teste",
    "1992-04-15",
    "61999998888",
  ]);
});

afterAll(async () => {
  await db?.close();
});

describe("agenda no PostgreSQL", () => {
  it("atualiza os dados pessoais do profissional com um celular válido", async () => {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      professionalUser,
    ]);
    await db.query(
      "select public.save_professional_profile($1, $2, $3::date, $4, $5)",
      ["Ana", "Profissional", "1990-03-12", "61988887777", "Ana de Teste"],
    );
    const profile = await db.query<{
      first_name: string;
      last_name: string;
      birth_date: string;
      phone: string;
    }>(
      "select first_name, last_name, birth_date::text, phone from public.user_profiles where id = $1",
      [professionalUser],
    );
    expect(profile.rows[0]).toEqual({
      first_name: "Ana",
      last_name: "Profissional",
      birth_date: "1990-03-12",
      phone: "61988887777",
    });
  });

  it("atualiza o perfil do cliente e o contato dos pedidos em aberto", async () => {
    await inTransaction(async () => {
      const id = await fixtureBooking();
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        customerUser,
      ]);
      await db.query(
        "select public.save_customer_profile($1, $2, $3::date, $4)",
        ["Cliente", "Atualizado", "1992-04-15", "61977776666"],
      );
      const booking = await db.query<{
        customer_name: string;
        customer_phone: string;
      }>(
        "select customer_name, customer_phone from public.bookings where id = $1",
        [id],
      );
      expect(booking.rows[0]).toEqual({
        customer_name: "Cliente Atualizado",
        customer_phone: "61977776666",
      });
    });
  });

  it("transforma uma conta comum em profissional no mesmo login", async () => {
    const result = await db.query<{ total: number }>(
      "select count(*)::integer total from public.weekly_schedules where professional_id = $1",
      [professionalId],
    );
    expect(result.rows[0].total).toBe(6);
    const profile = await db.query<{
      category: string;
      service_type: string;
      status: string;
    }>(
      `select catalog.category_id category, service.service_type, service.status
       from public.professional_services service
       join public.service_types catalog on catalog.id = service.service_type
       where service.id = $1`,
      [serviceId],
    );
    expect(profile.rows[0]).toEqual({
      category: "limpeza_organizacao",
      service_type: "faxineira_diarista",
      status: "active",
    });
    const regions = await db.query<{ region_name: string }>(
      "select region_name from public.professional_service_regions where professional_service_id = $1",
      [serviceId],
    );
    expect(regions.rows.map((region) => region.region_name)).toEqual(
      expect.arrayContaining(["Plano Piloto", "Água Quente"]),
    );
    expect(regions.rows).toHaveLength(2);

    await db.query(
      `insert into auth.users (id)
       values ('33333333-3333-4333-8333-333333333333')`,
    );
    const account = await db.query<{ id: string }>(
      "select id from public.user_profiles where id = '33333333-3333-4333-8333-333333333333'",
    );
    expect(account.rows[0].id).toBe("33333333-3333-4333-8333-333333333333");

    const profileColumns = await db.query<{ column_name: string }>(`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = 'user_profiles'
    `);
    expect(
      profileColumns.rows.map((column) => column.column_name),
    ).not.toContain("account_type");
  });

  it("carrega catálogos reais sem duplicar categoria no perfil", async () => {
    const result = await db.query<{
      categories: number;
      services: number;
      schedules: number;
    }>(`
      select
        (select count(*)::integer from public.service_categories) categories,
        (select count(*)::integer from public.service_types) services,
        (select count(*)::integer from public.administrative_regions) regions
    `);
    expect(result.rows[0]).toEqual({
      categories: 11,
      services: 80,
      regions: 35,
    });

    const columns = await db.query<{ column_name: string }>(`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = 'professionals'
    `);
    expect(columns.rows.map((column) => column.column_name)).not.toContain(
      "service_type",
    );
    expect(columns.rows.map((column) => column.column_name)).not.toContain(
      "service_title",
    );
  });

  it("cria a conta profissional completa a partir do cadastro", async () => {
    const signupUser = "77777777-7777-4777-8777-777777777777";
    await db.query(
      `insert into auth.users (id, email, raw_user_meta_data)
       values ($1, $2, $3::jsonb || jsonb_build_object(
         'protected_cpf', public.protect_signup_cpf($4, $2)))`,
      [
        signupUser,
        "carla@example.com",
        JSON.stringify({
          professional_signup: true,
          first_name: "Carla",
          last_name: "Oliveira",
          birth_date: "1992-06-15",
          phone: "61999998888",
          professional_name: "Carla Oliveira",
          neighborhoods: ["Plano Piloto", "Taguatinga"],
        }),
        "52998224725",
      ],
    );
    const result = await db.query<{
      first_name: string;
      cpf: string;
      display_name: string;
      regions: number;
    }>(
      `select profile.first_name, private.read_user_cpf(profile.id) cpf, professional.display_name,
         (select count(*)::integer from public.weekly_schedules schedule
          where schedule.professional_id = professional.id) schedules
       from public.user_profiles profile
       join public.professionals professional on professional.user_id = profile.id
       where profile.id = $1`,
      [signupUser],
    );
    expect(result.rows[0]).toEqual({
      first_name: "Carla",
      cpf: "52998224725",
      display_name: "Carla Oliveira",
      schedules: 6,
    });

    const duplicateCpfUser = "88888888-8888-4888-8888-888888888888";
    await expect(
      db.query(
        `insert into auth.users (id, email, raw_user_meta_data)
         values ($1, $2, $3::jsonb || jsonb_build_object(
           'protected_cpf', public.protect_signup_cpf($4, $2)))`,
        [
          duplicateCpfUser,
          "marina@example.com",
          JSON.stringify({
            professional_signup: true,
            first_name: "Marina",
            last_name: "Santos",
            birth_date: "1991-08-10",
            phone: "61988887777",
            professional_name: "Marina Santos",
            neighborhoods: ["Plano Piloto"],
          }),
          "52998224725",
        ],
      ),
    ).rejects.toThrow("CPF_ALREADY_REGISTERED");
    const duplicateAccount = await db.query<{ total: number }>(
      "select count(*)::integer total from auth.users where id = $1",
      [duplicateCpfUser],
    );
    expect(duplicateAccount.rows[0].total).toBe(0);
  });

  it("aceita um início em menos de duas horas e rejeita o instante atual ou passado", async () => {
    await db.exec("begin");
    try {
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
        customerUser,
      ]);
      await db.query(
        "update public.professional_services set duration_minutes = 30, buffer_minutes = 0 where id = $1",
        [serviceId],
      );
      await db.query(
        "delete from public.weekly_schedules where professional_id = $1",
        [professionalId],
      );
      await db.query(
        "insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute) select $1::uuid, day, 0, 1440 from generate_series(0, 6) day",
        [professionalId],
      );

      // Próxima meia hora, incluindo a virada da data em Brasília.
      const result = await db.query<{ create_booking: string }>(
        `select public.create_booking(
          $1,
          to_timestamp((floor(extract(epoch from now()) / 1800) + 1) * 1800),
          'Plano Piloto', 'Cliente Teste', '61999998888',
          'SQN 100, bloco A, 101', '',
          gen_random_uuid(), null, null
        )`,
        [serviceId],
      );
      expect(result.rows[0].create_booking).toBeTruthy();

      for (const offset of [0, -1]) {
        await db.exec("savepoint rejected_start");
        await expect(
          db.query(
            `select public.create_booking(
              $1, now() + make_interval(secs => $2),
              'Plano Piloto', 'Cliente Teste', '61999998888',
              'SQN 100, bloco A, 101', '',
              gen_random_uuid(), null, null
            )`,
            [serviceId, offset],
          ),
        ).rejects.toThrow("OUTSIDE_SCHEDULE");
        await db.exec("rollback to savepoint rejected_start");
      }
    } finally {
      await db.exec("rollback");
    }
  });

  it("torna a criação idempotente e rejeita horários sobrepostos", async () => {
    const startsAt = nextMondayAtTen();
    const requestId = "33333333-3333-4333-8333-333333333333";
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      customerUser,
    ]);
    const first = await db.query<{ create_booking: string }>(
      "select public.create_booking($1, $2, 'Plano Piloto', 'Cliente Teste', '61999998888', 'SQN 100, bloco A, 101', '', $3, $4, $5)",
      [serviceId, startsAt, requestId, -15.793889, -47.882778],
    );
    const retried = await db.query<{ create_booking: string }>(
      "select public.create_booking($1, $2, 'Plano Piloto', 'Cliente Teste', '61999998888', 'SQN 100, bloco A, 101', '', $3, $4, $5)",
      [serviceId, startsAt, requestId, -15.793889, -47.882778],
    );
    expect(retried.rows[0].create_booking).toBe(first.rows[0].create_booking);

    await expect(
      db.query(
        "select public.create_booking($1, $2, 'Taguatinga', 'Cliente Teste', '61999998888', 'QNM 1, bloco A, 10', '', $3, null, null)",
        [
          serviceId,
          new Date(Date.parse(startsAt) + 3 * 60 * 60_000).toISOString(),
          "12121212-1212-4121-8121-121212121212",
        ],
      ),
    ).rejects.toThrow("AREA_NOT_SERVED");

    await expect(
      db.query(
        "select public.create_booking($1, $2, 'Plano Piloto', 'Cliente Teste', '61999998888', 'SQN 101, bloco B, 202', '', $3, null, null)",
        [
          serviceId,
          new Date(Date.parse(startsAt) + 30 * 60_000).toISOString(),
          "44444444-4444-4444-8444-444444444444",
        ],
      ),
    ).rejects.toThrow("SLOT_UNAVAILABLE");

    const count = await db.query<{
      total: number;
      status: string;
      customer_name: string;
      customer_email: string;
      customer_phone: string;
      location_latitude: string;
      location_longitude: string;
    }>(
      "select count(*)::integer total, min(status) status, min(customer_name) customer_name, min(customer_email) customer_email, min(customer_phone) customer_phone, min(location_latitude)::text location_latitude, min(location_longitude)::text location_longitude from public.bookings",
    );
    expect(count.rows[0].total).toBe(1);
    expect(count.rows[0]).toMatchObject({
      status: "pending",
      customer_name: "Cliente Teste",
      customer_email: "cliente@example.com",
      customer_phone: "61999998888",
      location_latitude: "-15.793889",
      location_longitude: "-47.882778",
    });

    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      professionalUser,
    ]);
    await expect(
      db.query(
        "select public.change_booking_status((select id from public.bookings limit 1), 'cancelled')",
      ),
    ).rejects.toThrow("CANCELLATION_REASON_REQUIRED");
    await db.query(
      "select public.change_booking_status((select id from public.bookings limit 1), 'confirmed')",
    );

    const subscription = await db.query<{
      status: string;
      monthly_price_cents: number;
    }>(
      "select status, monthly_price_cents from public.professional_subscriptions where professional_id = $1",
      [professionalId],
    );
    expect(subscription.rows[0]).toEqual({
      status: "trial",
      monthly_price_cents: 8000,
    });

    await db.query(
      `update public.professional_subscriptions
       set trial_started_at = now() - interval '31 days',
           trial_ends_at = now() - interval '1 day'
       where professional_id = $1`,
      [professionalId],
    );
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      customerUser,
    ]);
    await expect(
      db.query(
        "select public.create_booking($1, $2, 'Plano Piloto', 'Cliente Teste', '61999998888', 'SQN 105, bloco A, 505', '', $3, null, null)",
        [serviceId, startsAt, "77777777-7777-4777-8777-777777777777"],
      ),
    ).rejects.toThrow("PROFESSIONAL_PLAN_INACTIVE");
  });

  it("permite que um profissional também contrate outro profissional", async () => {
    const startsAt = nextMondayAtTen();
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      customerUser,
    ]);
    const profile = await db.query<{
      complete_professional_registration: string;
    }>(`
      select public.complete_professional_registration(
        'Bruno', 'de Teste', '16899535009', '1990-05-20', '61988887777',
        'Bruno de Teste'
      )
    `);
    const secondProfessionalId =
      profile.rows[0].complete_professional_registration;
    const service = await db.query<{ save_professional_service: string }>(`
      select public.save_professional_service(
        null, 'eletricista', 'Instalação elétrica residencial',
        'Instalação elétrica residencial para validar o atendimento entre profissionais.',
        15000, 60, array['Plano Piloto']::text[]
      )
    `);

    await expect(
      db.query(
        "select public.create_booking($1, $2, 'Plano Piloto', 'Cliente Teste', '61999998888', 'SQN 102, bloco C, 303', '', $3, null, null)",
        [
          service.rows[0].save_professional_service,
          startsAt,
          "55555555-5555-4555-8555-555555555555",
        ],
      ),
    ).rejects.toThrow("OWN_BOOKING");

    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      professionalUser,
    ]);
    await db.query(
      "select public.create_booking($1, $2, 'Plano Piloto', 'Ana de Teste', '61988887777', 'SQN 103, bloco D, 404', '', $3, null, null)",
      [
        service.rows[0].save_professional_service,
        startsAt,
        "66666666-6666-4666-8666-666666666666",
      ],
    );
    const booking = await db.query<{
      customer_id: string;
      professional_id: string;
    }>(
      "select customer_id, professional_id from public.bookings where customer_id = $1",
      [professionalUser],
    );
    expect(booking.rows[0]).toEqual({
      customer_id: professionalUser,
      professional_id: secondProfessionalId,
    });
  });

  it("salva preferências do cliente e reagenda sem perder o vínculo", async () => {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      customerUser,
    ]);
    const address = await db.query<{ save_customer_address: string }>(
      "select public.save_customer_address('Casa', 'SQN 100, bloco A, apartamento 101', 'Plano Piloto', -15.793889, -47.882778, 'Portão azul')",
    );
    expect(address.rows[0].save_customer_address).toMatch(/^[0-9a-f-]{36}$/);
    const firstToggle = await db.query<{
      toggle_customer_favorite: boolean;
    }>("select public.toggle_customer_favorite($1)", [serviceId]);
    const secondToggle = await db.query<{
      toggle_customer_favorite: boolean;
    }>("select public.toggle_customer_favorite($1)", [serviceId]);
    expect(firstToggle.rows[0].toggle_customer_favorite).toBe(true);
    expect(secondToggle.rows[0].toggle_customer_favorite).toBe(false);

    await db.query(
      `update public.professional_subscriptions
       set status = 'trial', trial_ends_at = now() + interval '1 day'
       where professional_id = $1`,
      [professionalId],
    );
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      professionalUser,
    ]);
    await db.query(
      'select public.set_schedule(\'[{"weekday": 1, "start_minute": 600, "end_minute": 1080}]\'::jsonb)',
    );
    const schedule = await db.query<{
      weekday: number;
      start_minute: number;
      end_minute: number;
    }>(
      "select weekday, start_minute, end_minute from public.weekly_schedules where professional_id = $1",
      [professionalId],
    );
    expect(schedule.rows).toEqual([
      { weekday: 1, start_minute: 600, end_minute: 1080 },
    ]);
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      customerUser,
    ]);
    const original = await db.query<{ id: string }>(
      "select id from public.bookings where customer_id = $1 and professional_id = $2 order by created_at limit 1",
      [customerUser, professionalId],
    );
    const newStart = new Date(
      Date.parse(nextMondayAtTen()) + 7 * 24 * 60 * 60_000,
    ).toISOString();
    const rescheduled = await db.query<{ reschedule_booking: string }>(
      "select public.reschedule_booking($1, $2, 'Cliente Teste', '61999998888', 'Plano Piloto', 'SQN 100, bloco A, 101', '', $3, -15.793889, -47.882778)",
      [original.rows[0].id, newStart, "99999999-9999-4999-8999-999999999999"],
    );
    const result = await db.query<{
      status: string;
      rescheduled_from_id: string;
    }>(
      "select status, rescheduled_from_id from public.bookings where id = $1",
      [rescheduled.rows[0].reschedule_booking],
    );
    expect(result.rows[0]).toEqual({
      status: "pending",
      rescheduled_from_id: original.rows[0].id,
    });
  });

  it("processa webhooks da Stripe uma vez e preserva o estado mais recente", async () => {
    const customerId = "cus_stripe_test";
    const subscriptionId = "sub_stripe_test";
    const checkout = await db.query<{ processed: boolean }>(
      `select public.record_stripe_checkout_event(
        $1, $2, $3::timestamptz, $4::uuid, $5, $6
      ) as processed`,
      [
        "evt_checkout_1",
        "checkout.session.completed",
        "2026-09-16T12:00:00.000Z",
        professionalId,
        customerId,
        subscriptionId,
      ],
    );
    expect(checkout.rows[0].processed).toBe(true);

    const active = await db.query<{ processed: boolean }>(
      `select public.sync_stripe_subscription_event(
        $1, $2, $3::timestamptz, $4, $5, $6, $7::timestamptz, $8::uuid
      ) as processed`,
      [
        "evt_subscription_active",
        "customer.subscription.updated",
        "2026-09-16T12:01:00.000Z",
        subscriptionId,
        customerId,
        "active",
        "2026-10-16T12:01:00.000Z",
        professionalId,
      ],
    );
    expect(active.rows[0].processed).toBe(true);

    const duplicate = await db.query<{ processed: boolean }>(
      `select public.sync_stripe_subscription_event(
        $1, $2, $3::timestamptz, $4, $5, $6, $7::timestamptz, $8::uuid
      ) as processed`,
      [
        "evt_subscription_active",
        "customer.subscription.updated",
        "2026-09-16T12:01:00.000Z",
        subscriptionId,
        customerId,
        "active",
        "2026-10-16T12:01:00.000Z",
        professionalId,
      ],
    );
    expect(duplicate.rows[0].processed).toBe(false);

    await db.query(
      `select public.sync_stripe_subscription_event(
        $1, $2, $3::timestamptz, $4, $5, $6, null, $7::uuid
      )`,
      [
        "evt_subscription_stale",
        "customer.subscription.deleted",
        "2026-09-16T12:00:30.000Z",
        subscriptionId,
        customerId,
        "canceled",
        professionalId,
      ],
    );

    const subscription = await db.query<{
      status: string;
      stripe_status: string;
      stripe_customer_id: string;
      stripe_subscription_id: string;
    }>(
      `select status, stripe_status, stripe_customer_id, stripe_subscription_id
       from public.professional_subscriptions
       where professional_id = $1`,
      [professionalId],
    );
    expect(subscription.rows[0]).toEqual({
      status: "active",
      stripe_status: "active",
      stripe_customer_id: customerId,
      stripe_subscription_id: subscriptionId,
    });
  });

  it("vincula cada foto à oferta que o profissional escolheu", async () => {
    const path = `${professionalUser}/gallery/99999999-9999-4999-8999-999999999999.webp`;
    await db.query(
      "insert into storage.objects (bucket_id, name, owner_id) values ('professional-media', $1, $2)",
      [path, professionalUser],
    );
    const permission = await db.query<{ allowed: boolean }>(
      `select has_function_privilege(
        'authenticated',
        'public.add_professional_service_gallery_image(uuid, text)',
        'execute'
      ) as allowed`,
    );
    expect(permission.rows[0].allowed).toBe(false);

    await db.exec("set role service_role");
    const image = await db.query<{
      add_moderated_professional_service_gallery_image: string;
    }>(
      "select public.add_moderated_professional_service_gallery_image($1, $2, $3)",
      [professionalUser, serviceId, path],
    );
    await db.exec("reset role");
    const gallery = await db.query<{
      professional_service_id: string;
      storage_path: string;
    }>(
      "select professional_service_id, storage_path from public.professional_service_gallery_images where id = $1",
      [image.rows[0].add_moderated_professional_service_gallery_image],
    );
    expect(gallery.rows[0]).toEqual({
      professional_service_id: serviceId,
      storage_path: path,
    });
  });

  it("permite pausar e excluir um serviço sem apagar o histórico", async () => {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      professionalUser,
    ]);
    await db.query(
      "select public.set_professional_service_status($1, 'paused')",
      [serviceId],
    );
    const paused = await db.query<{ status: string }>(
      "select status from public.professional_services where id = $1",
      [serviceId],
    );
    expect(paused.rows[0].status).toBe("paused");

    await db.query("select public.delete_professional_service($1)", [
      serviceId,
    ]);
    const booking = await db.query<{ professional_service_id: string | null }>(
      "select professional_service_id from public.bookings where professional_id = $1",
      [professionalId],
    );
    expect(booking.rows[0].professional_service_id).toBeNull();
  });
});

async function inTransaction(run: () => Promise<void>) {
  await db.exec("begin");
  try {
    await run();
  } finally {
    await db.exec("rollback");
  }
}

async function fixtureBooking() {
  const result = await db.query<{ id: string }>(
    `insert into public.bookings (
      request_id, professional_id, customer_id, professional_name, service_title,
      starts_at, ends_at, price_cents, neighborhood, address, status,
      customer_name, customer_email, customer_phone
    ) values (
      gen_random_uuid(), $1, $2, 'Ana de Teste', 'Teste de atendimento',
      now() + interval '2 days', now() + interval '2 days 1 hour',
      18000, 'Plano Piloto', 'Endereço fictício de teste', 'pending',
      'Cliente', 'cliente@example.com', '61999998888'
    ) returning id`,
    [professionalId, customerUser],
  );
  return result.rows[0].id;
}

describe("prontidão para lançamento", () => {
  it("permite ao profissional iniciar um atendimento confirmado antes do horário marcado", async () => {
    await inTransaction(async () => {
      const id = await fixtureBooking();
      await db.exec("grant usage on schema auth to authenticated");
      await db.exec("set local role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        professionalUser,
      ]);
      await db.query("select public.change_booking_status($1, 'confirmed')", [
        id,
      ]);
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        customerUser,
      ]);
      await db.exec("savepoint denied");
      await expect(
        db.query("select public.change_booking_status($1, 'in_progress')", [
          id,
        ]),
      ).rejects.toThrow("INVALID_TRANSITION");
      await db.exec("rollback to savepoint denied");
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        professionalUser,
      ]);
      await db.query("select public.change_booking_status($1, 'in_progress')", [
        id,
      ]);
      const booking = await db.query<{ status: string }>(
        "select status from public.bookings where id = $1",
        [id],
      );
      expect(booking.rows[0].status).toBe("in_progress");
    });
  });

  it("continua permitindo iniciar um atendimento após o horário marcado", async () => {
    await inTransaction(async () => {
      const id = await fixtureBooking();
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        professionalUser,
      ]);
      await db.query("select public.change_booking_status($1, 'confirmed')", [
        id,
      ]);
      await db.query(
        "update public.bookings set starts_at = now() - interval '2 days', ends_at = now() - interval '2 days' + interval '1 hour' where id = $1",
        [id],
      );
      await db.exec("grant usage on schema auth to authenticated");
      await db.exec("set local role authenticated");
      await db.query("select public.change_booking_status($1, 'in_progress')", [
        id,
      ]);
      const booking = await db.query<{ status: string }>(
        "select status from public.bookings where id = $1",
        [id],
      );
      expect(booking.rows[0].status).toBe("in_progress");
    });
  });

  it("isola agendamentos com o papel authenticated e nega escrita direta", async () => {
    await inTransaction(async () => {
      const id = await fixtureBooking();
      await db.exec("grant usage on schema auth to anon, authenticated");
      await db.exec("set local role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        customerUser,
      ]);
      expect(
        (await db.query("select id from public.bookings where id = $1", [id]))
          .rows,
      ).toHaveLength(1);
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        professionalUser,
      ]);
      expect(
        (await db.query("select id from public.bookings where id = $1", [id]))
          .rows,
      ).toHaveLength(1);
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        "33333333-3333-4333-8333-333333333333",
      ]);
      expect(
        (await db.query("select id from public.bookings where id = $1", [id]))
          .rows,
      ).toHaveLength(0);
      await db.exec("savepoint denied");
      await expect(
        db.query(
          "update public.bookings set status = 'completed' where id = $1",
          [id],
        ),
      ).rejects.toThrow(/permission denied/i);
      await db.exec("rollback to savepoint denied");
      await expect(
        db.query("select public.cancel_booking($1, 'Tentativa indevida')", [
          id,
        ]),
      ).rejects.toThrow("INVALID_TRANSITION");
    });
  });

  it("nega dados privados, fila e cobrança a anônimos e outros usuários", async () => {
    for (const role of ["anon", "authenticated"]) {
      await inTransaction(async () => {
        await db.exec("grant usage on schema auth to anon, authenticated");
        await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
          customerUser,
        ]);
        await db.exec("set local role " + role);
        for (const sql of [
          "select * from public.booking_notifications",
          "select * from public.billing_checkout_attempts",
          "select * from public.claim_booking_notifications(10)",
          "select public.account_deletion_ready()",
          "select public.protect_signup_cpf('52998224725', 'test@example.com')",
        ]) {
          await db.exec("savepoint denied");
          await expect(db.query(sql)).rejects.toThrow(/permission denied/i);
          await db.exec("rollback to savepoint denied");
        }
        if (role === "anon") {
          await expect(
            db.query("select * from public.bookings"),
          ).rejects.toThrow(/permission denied/i);
        } else {
          const result = await db.query<{ id: string }>(
            "select id from public.user_profiles",
          );
          expect(result.rows.every((row) => row.id === customerUser)).toBe(
            true,
          );
        }
      });
    }
  });

  it("recusa com motivo, preserva auditoria, libera horário e enfileira avisos", async () => {
    await inTransaction(async () => {
      const id = await fixtureBooking();
      await db.query(
        `insert into public.busy_intervals(professional_id, booking_id, kind, starts_at, ends_at)
        select professional_id, id, 'booking', starts_at, ends_at from public.bookings where id = $1`,
        [id],
      );
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        professionalUser,
      ]);
      await db.exec("savepoint reason");
      await expect(
        db.query("select public.cancel_booking($1, '')", [id]),
      ).rejects.toThrow("CANCELLATION_REASON_REQUIRED");
      await db.exec("rollback to savepoint reason");
      await db.query(
        "select public.cancel_booking($1, 'Imprevisto na agenda')",
        [id],
      );
      const result = await db.query(
        "select status, cancellation_reason, cancelled_by from public.bookings where id = $1",
        [id],
      );
      expect(result.rows[0]).toMatchObject({
        status: "cancelled",
        cancellation_reason: "Imprevisto na agenda",
        cancelled_by: professionalUser,
      });
      expect(
        (
          await db.query(
            "select id from public.busy_intervals where booking_id = $1",
            [id],
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(
            "select id from public.booking_notifications where booking_id = $1 and kind = 'cancelled'",
            [id],
          )
        ).rows,
      ).toHaveLength(2);
    });
  });

  it("rejeita cancelamento após início e confirmação de pedido expirado", async () => {
    await inTransaction(async () => {
      const id = await fixtureBooking();
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        professionalUser,
      ]);
      await db.query(
        "update public.bookings set created_at = now() - interval '31 minutes' where id = $1",
        [id],
      );
      await db.exec("savepoint expired");
      await expect(
        db.query("select public.change_booking_status($1, 'confirmed')", [id]),
      ).rejects.toThrow("INVALID_TRANSITION");
      await db.exec("rollback to savepoint expired");
      await db.query(
        "update public.bookings set starts_at = now() - interval '1 hour' where id = $1",
        [id],
      );
      await expect(
        db.query("select public.cancel_booking($1, 'Imprevisto na agenda')", [
          id,
        ]),
      ).rejects.toThrow("INVALID_TRANSITION");
    });
  });

  it("fila recupera falha, exige token da tentativa e não reenvia aviso concluído", async () => {
    await inTransaction(async () => {
      await db.exec("delete from public.booking_notifications");
      const id = await fixtureBooking();
      const claimed = await db.query<{
        id: string;
        lease_token: string;
        attempts: number;
        payload: { customerPhone: string };
      }>("select * from public.claim_booking_notifications(10)");
      expect(claimed.rows).toHaveLength(1);
      const job = claimed.rows[0];
      expect(job.attempts).toBe(1);
      expect(job.payload.customerPhone).toBe("61999998888");
      expect(
        (await db.query("select * from public.claim_booking_notifications(10)"))
          .rows,
      ).toHaveLength(0);
      await db.query(
        "select public.finish_booking_notification($1, gen_random_uuid(), true)",
        [job.id],
      );
      expect(
        (
          await db.query<{ status: string }>(
            "select status from public.booking_notifications where id = $1",
            [job.id],
          )
        ).rows[0].status,
      ).toBe("processing");
      await db.query(
        "select public.finish_booking_notification($1, $2, false)",
        [job.id, job.lease_token],
      );
      await db.query(
        "update public.booking_notifications set available_at = now() where booking_id = $1",
        [id],
      );
      const retried = await db.query<{ id: string; lease_token: string }>(
        "select * from public.claim_booking_notifications(10)",
      );
      expect(retried.rows[0].lease_token).not.toBe(job.lease_token);
      await db.query(
        "select public.finish_booking_notification($1, $2, true)",
        [job.id, retried.rows[0].lease_token],
      );
      expect(
        (await db.query("select * from public.claim_booking_notifications(10)"))
          .rows,
      ).toHaveLength(0);
    });
  });

  it("suprime aviso de pedido cancelado e interrompe novas tentativas depois de 23h", async () => {
    await inTransaction(async () => {
      await db.exec("delete from public.booking_notifications");
      const id = await fixtureBooking();
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [
        customerUser,
      ]);
      await db.query("select public.cancel_booking($1, '')", [id]);
      await db.query(
        "update public.booking_notifications set created_at = now() - interval '24 hours' where kind = 'cancelled'",
      );
      expect(
        (await db.query("select * from public.claim_booking_notifications(10)"))
          .rows,
      ).toHaveLength(0);
      const statuses = await db.query<{ kind: string; status: string }>(
        "select kind, status from public.booking_notifications",
      );
      expect(statuses.rows.find((r) => r.kind === "requested")?.status).toBe(
        "skipped",
      );
      expect(
        statuses.rows
          .filter((r) => r.kind === "cancelled")
          .every((r) => r.status === "failed"),
      ).toBe(true);
    });
  });

  it("reutiliza tentativa de cobrança e só libera o identificador esperado", async () => {
    await inTransaction(async () => {
      const first = await db.query<{ attempt_id: string; price_id: string }>(
        "select * from public.get_checkout_attempt($1, 'cus_test', 'price_test', 'http://localhost:3000')",
        [professionalId],
      );
      const second = await db.query<{ attempt_id: string; price_id: string }>(
        "select * from public.get_checkout_attempt($1, 'cus_other', 'price_other', 'http://localhost:4000')",
        [professionalId],
      );
      expect(second.rows[0]).toEqual(first.rows[0]);
      await db.query(
        "select public.release_checkout_attempt($1, gen_random_uuid())",
        [professionalId],
      );
      expect(
        (
          await db.query(
            "select * from public.billing_checkout_attempts where professional_id=$1",
            [professionalId],
          )
        ).rows,
      ).toHaveLength(1);
      await db.query("select public.release_checkout_attempt($1, $2)", [
        professionalId,
        first.rows[0].attempt_id,
      ]);
      expect(
        (
          await db.query(
            "select * from public.billing_checkout_attempts where professional_id=$1",
            [professionalId],
          )
        ).rows,
      ).toHaveLength(0);
    });
  });
});

describe("exclusão de conta", () => {
  it("apaga o CPF criptografado junto com a conta", async () => {
    await inTransaction(async () => {
      const userId = "77777777-7777-4777-8777-777777777777";
      const cpf = await db.query<{ vault_secret_id: string }>(
        "select vault_secret_id from private.user_cpfs where user_id = $1",
        [userId],
      );
      expect(cpf.rows).toHaveLength(1);
      await db.query("delete from auth.users where id = $1", [userId]);
      expect(
        (
          await db.query(
            "select user_id from private.user_cpfs where user_id = $1",
            [userId],
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query("select id from vault.secrets where id = $1", [
            cpf.rows[0].vault_secret_id,
          ])
        ).rows,
      ).toHaveLength(0);
    });
  });

  it("remove agendamentos e dados vinculados ao excluir o cliente", async () => {
    await inTransaction(async () => {
      const id = await fixtureBooking();
      await db.query(
        "insert into public.customer_addresses(customer_id, label, address, neighborhood, is_default) values ($1, 'Casa para exclusao', 'SQN 100, bloco A', 'Plano Piloto', false)",
        [customerUser],
      );
      await db.query("delete from auth.users where id = $1", [customerUser]);
      expect(
        (await db.query("select id from public.bookings where id = $1", [id]))
          .rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(
            "select id from public.customer_addresses where customer_id = $1",
            [customerUser],
          )
        ).rows,
      ).toHaveLength(0);
    });
  });

  it("remove agendamentos e perfil profissional ao excluir o profissional", async () => {
    await inTransaction(async () => {
      const id = await fixtureBooking();
      await db.query("delete from auth.users where id = $1", [
        professionalUser,
      ]);
      expect(
        (await db.query("select id from public.bookings where id = $1", [id]))
          .rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query("select id from public.professionals where id = $1", [
            professionalId,
          ])
        ).rows,
      ).toHaveLength(0);
    });
  });

  it("preserva agendamento alheio ao apagar somente quem o cancelou", async () => {
    await inTransaction(async () => {
      const id = await fixtureBooking();
      const thirdUser = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      await db.query("insert into auth.users(id) values ($1)", [thirdUser]);
      await db.query(
        "update public.bookings set cancelled_by = $1 where id = $2",
        [thirdUser, id],
      );
      await db.query("delete from auth.users where id = $1", [thirdUser]);
      const booking = await db.query<{ cancelled_by: string | null }>(
        "select cancelled_by from public.bookings where id = $1",
        [id],
      );
      expect(booking.rows[0].cancelled_by).toBeNull();
    });
  });
});
