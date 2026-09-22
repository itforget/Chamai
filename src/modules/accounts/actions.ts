"use server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createStripeClient } from "@/lib/stripe";
import { AccountDeletionError, eraseUserAccount } from "./deletion";
import {
  customerProfileInput,
  normalizeCpf,
  professionalRegistrationInput,
} from "./validation";

function registrationErrorMessage(message: string) {
  if (message.includes("CPF_ALREADY_REGISTERED"))
    return "Este CPF já está vinculado a outra conta.";
  return "Não foi possível criar a conta. Confira os dados ou tente entrar.";
}

export async function authenticate(input: {
  email: string;
  password: string;
  name: string;
  signup: boolean;
}) {
  const parsed = z
    .object({
      email: z.email(),
      password: z.string().min(8).max(128),
      name: z.string().trim().max(80),
      signup: z.boolean(),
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
      message: "O acesso está temporariamente indisponível. Tente novamente.",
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
        data: { name: input.name.trim() },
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

export async function saveCustomerProfile(input: unknown) {
  const parsed = customerProfileInput.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0].message };
  const client = await createClient();
  if (!client)
    return {
      ok: false,
      message: "Não foi possível salvar seu perfil. Tente novamente.",
    };
  const profile = parsed.data;
  const { error } = await client.rpc("save_customer_profile", {
    p_first_name: profile.firstName,
    p_last_name: profile.lastName,
    p_birth_date: profile.birthDate,
    p_phone: profile.phone,
  });
  if (error)
    return {
      ok: false,
      message: "Confira os dados do perfil e tente novamente.",
    };
  revalidatePath("/");
  return { ok: true, message: "Perfil atualizado." };
}

export async function deleteOwnAccount(confirmation: string) {
  if (confirmation !== "EXCLUIR")
    return { ok: false, message: "Digite EXCLUIR para confirmar." };
  const client = await createClient();
  const admin = createAdminClient();
  if (!client || !admin)
    return {
      ok: false,
      message: "A exclusão está temporariamente indisponível. Tente novamente.",
    };
  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();
  if (authError || !user)
    return { ok: false, message: "Entre na sua conta para continuar." };

  try {
    await eraseUserAccount(admin, createStripeClient(), user.id);
  } catch (error) {
    if (error instanceof AccountDeletionError) {
      return {
        ok: false,
        message:
          error.code === "active_bookings"
            ? "Conclua ou cancele seus agendamentos em aberto antes de excluir a conta."
            : error.code === "billing_unavailable"
              ? "Não foi possível cancelar a assinatura. Tente novamente mais tarde."
              : "A exclusão está temporariamente indisponível. Tente novamente mais tarde.",
      };
    }
    console.error("account_deletion_failed");
    return {
      ok: false,
      message:
        "Não foi possível excluir a conta. Tente novamente ou fale com o suporte.",
    };
  }

  await client.auth.signOut({ scope: "local" });
  revalidatePath("/");
  return { ok: true, message: "Conta excluída." };
}

export async function registerProfessional(input: unknown) {
  const parsed = professionalRegistrationInput.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0].message };

  const client = await createClient();
  if (!client)
    return {
      ok: false,
      message: "O cadastro está temporariamente indisponível. Tente novamente.",
    };

  const details = parsed.data;
  const {
    data: { user },
  } = await client.auth.getUser();

  if (user) {
    const { error } = await client.rpc("complete_professional_registration", {
      p_first_name: details.firstName,
      p_last_name: details.lastName,
      p_cpf: normalizeCpf(details.cpf),
      p_birth_date: details.birthDate,
      p_phone: details.phone,
      p_display_name: details.professionalName,
    });
    if (error)
      return {
        ok: false,
        message: registrationErrorMessage(error.message),
      };
    revalidatePath("/");
    return { ok: true, message: "Perfil profissional criado!" };
  }

  if (!details.email || !details.password)
    return { ok: false, message: "Informe seu e-mail e uma senha." };

  const admin = createAdminClient();
  if (!admin)
    return {
      ok: false,
      message: "O cadastro está temporariamente indisponível. Tente novamente.",
    };
  const { data: protectedCpf, error: protectionError } = await admin.rpc(
    "protect_signup_cpf",
    { p_cpf: normalizeCpf(details.cpf), p_email: details.email },
  );
  if (protectionError || typeof protectedCpf !== "string")
    return {
      ok: false,
      message:
        "Não foi possível proteger os dados do cadastro. Tente novamente.",
    };

  const siteUrl = (process.env.SITE_URL || "http://localhost:3000").replace(
    /\/$/,
    "",
  );
  const { data, error } = await client.auth.signUp({
    email: details.email,
    password: details.password,
    options: {
      data: {
        name: `${details.firstName} ${details.lastName}`,
        first_name: details.firstName,
        last_name: details.lastName,
        protected_cpf: protectedCpf,
        birth_date: details.birthDate,
        phone: details.phone,
        professional_signup: true,
        professional_name: details.professionalName,
      },
      emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent("/?professional=1")}`,
    },
  });
  if (error)
    return {
      ok: false,
      message: registrationErrorMessage(error.message),
    };
  revalidatePath("/");
  return {
    ok: true,
    message: data.session
      ? "Conta profissional criada!"
      : "Confira seu e-mail para confirmar o cadastro.",
    confirmation: !data.session,
  };
}
