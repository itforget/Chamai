import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const professionalUser = "11111111-1111-4111-8111-111111111111";
const customerUser = "22222222-2222-4222-8222-222222222222";
let db: PGlite;
let professionalId: string;

function nextMondayAtTen(): string {
  const date = new Date();
  date.setUTCHours(13, 0, 0, 0); // 10h em Brasília (UTC-3)
  const days = (8 - date.getUTCDay()) % 7 || 7;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}

beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } });
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create schema extensions;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${professionalUser}'), ('${customerUser}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  const migrationsDirectory = new URL(
    "../supabase/migrations/",
    import.meta.url,
  );
  const migrations = (await readdir(migrationsDirectory))
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const migration of migrations) {
    await db.exec(
      await readFile(new URL(migration, migrationsDirectory), "utf8"),
    );
  }
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
    professionalUser,
  ]);
  const registered = await db.query<{ register_professional: string }>(`
    select public.register_professional(
      'Ana de Teste', 'faxineira_diarista', 'Limpeza residencial de 4 horas',
      'Limpeza de manutenção para validar o fluxo transacional do aplicativo.',
      18000, 240, array['Plano Piloto', 'Água Quente']::text[]
    )
  `);
  professionalId = registered.rows[0].register_professional;
});

afterAll(async () => {
  await db?.close();
});

describe("agenda no PostgreSQL", () => {
  it("registra perfil e agenda inicial de segunda a sábado", async () => {
    const result = await db.query<{ total: number }>(
      "select count(*)::integer total from public.weekly_schedules where professional_id = $1",
      [professionalId],
    );
    expect(result.rows[0].total).toBe(6);
    const profile = await db.query<{ category: string; service_type: string }>(
      `select service.category_id category, professional.service_type
       from public.professionals professional
       join public.service_types service on service.id = professional.service_type
       where professional.id = $1`,
      [professionalId],
    );
    expect(profile.rows[0]).toEqual({
      category: "limpeza_organizacao",
      service_type: "faxineira_diarista",
    });
    const regions = await db.query<{ region_name: string }>(
      "select region_name from public.professional_regions where professional_id = $1",
      [professionalId],
    );
    expect(regions.rows.map((region) => region.region_name)).toEqual(
      expect.arrayContaining(["Plano Piloto", "Água Quente"]),
    );
    expect(regions.rows).toHaveLength(2);
  });

  it("carrega catálogos reais sem duplicar categoria no perfil", async () => {
    const result = await db.query<{
      categories: number;
      services: number;
      regions: number;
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
      "category",
    );
    expect(columns.rows.map((column) => column.column_name)).not.toContain(
      "neighborhoods",
    );
  });

  it("torna a criação idempotente e rejeita horários sobrepostos", async () => {
    const startsAt = nextMondayAtTen();
    const requestId = "33333333-3333-4333-8333-333333333333";
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
      customerUser,
    ]);
    const first = await db.query<{ create_booking: string }>(
      "select public.create_booking($1, $2, 'Plano Piloto', 'SQN 100, bloco A, 101', '', $3)",
      [professionalId, startsAt, requestId],
    );
    const retried = await db.query<{ create_booking: string }>(
      "select public.create_booking($1, $2, 'Plano Piloto', 'SQN 100, bloco A, 101', '', $3)",
      [professionalId, startsAt, requestId],
    );
    expect(retried.rows[0].create_booking).toBe(first.rows[0].create_booking);

    await expect(
      db.query(
        "select public.create_booking($1, $2, 'Plano Piloto', 'SQN 101, bloco B, 202', '', $3)",
        [
          professionalId,
          new Date(Date.parse(startsAt) + 30 * 60_000).toISOString(),
          "44444444-4444-4444-8444-444444444444",
        ],
      ),
    ).rejects.toThrow("SLOT_UNAVAILABLE");

    const count = await db.query<{ total: number }>(
      "select count(*)::integer total from public.bookings",
    );
    expect(count.rows[0].total).toBe(1);
  });
});
