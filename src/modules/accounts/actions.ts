"use server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export async function authenticate(input: {
  email: string;
  password: string;
  name: string;
  signup: boolean;
  accountType: "customer" | "professional";
}) {
  const parsed = z
    .object({
      email: z.email(),
      password: z.string().min(8).max(128),
      name: z.string().trim().max(80),
      signup: z.boolean(),
      accountType: z.enum(["customer", "professional"]),
    })
    .safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: "Use um e-mail válido e uma senha com pelo menos 8 caracteres.",
    };
  if (input.signup && input.name.trim().length < 3)
    return { ok: false, message: "Informe seu nome completo." };
  const client = await createClient();
  if (!client)
    return {
      ok: false,
      message: "Configure a conexão com o Supabase para acessar sua conta.",
    };
  if (input.signup) {
    const siteUrl = (process.env.SITE_URL || "http://localhost:3000").replace(
      /\/$/,
      "",
    );
    const { data, error } = await client.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: { name: input.name.trim(), account_type: input.accountType },
        emailRedirectTo: `${siteUrl}/auth/callback`,
      },
    });
    if (error)
      return {
        ok: false,
        message:
          "Não foi possível criar a conta. Verifique os dados ou tente entrar.",
      };
    revalidatePath("/");
    return {
      ok: true,
      message: data.session
        ? "Conta criada!"
        : "Confira seu e-mail para confirmar o cadastro. Depois volte para entrar.",
      confirmation: !data.session,
    };
  }
  const { error } = await client.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });
  if (error)
    return {
      ok: false,
      message: "E-mail ou senha inválidos, ou e-mail ainda não confirmado.",
    };
  revalidatePath("/");
  return { ok: true, message: "Você entrou na sua conta." };
}

export async function signOut() {
  const client = await createClient();
  if (client) await client.auth.signOut();
  revalidatePath("/");
}
