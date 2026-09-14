"use client";

import { useState, useTransition } from "react";
import { ArrowRight, BriefcaseBusiness, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registerProfessional } from "@/modules/accounts/actions";
import type { Viewer } from "@/modules/marketplace/types";
import { Dialog } from "./dialog";
import { GoogleIcon } from "./auth-dialog";

const fieldClass =
  "min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15";

export function ProfessionalRegistrationDialog({
  viewer,
  neighborhoods,
  onClose,
  onLogin,
  onSuccess,
}: {
  viewer: Viewer | null;
  neighborhoods: string[];
  onClose: () => void;
  onLogin: () => void;
  onSuccess: () => void;
}) {
  const [selectedRegions, setSelectedRegions] = useState(
    viewer?.professionalRegions || [],
  );
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [pending, startTransition] = useTransition();
  const nameParts = viewer?.name.trim().split(/\s+/) || [];
  const maxBirthDate = new Date();
  maxBirthDate.setFullYear(maxBirthDate.getFullYear() - 18);

  function continueWithGoogle() {
    startTransition(async () => {
      setMessage("");
      const client = createClient();
      if (!client) {
        setMessage("O acesso com Google está temporariamente indisponível.");
        return;
      }
      const next = encodeURIComponent("/?professional=1");
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${next}`,
        },
      });
      if (error)
        setMessage("Não foi possível continuar com Google. Tente novamente.");
    });
  }

  return (
    <Dialog
      title={
        viewer
          ? "Complete seu perfil profissional"
          : "Crie sua conta profissional"
      }
      onClose={onClose}
      wide
    >
      <form
        className="grid gap-5 p-5 md:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setMessage("");
          setSuccess(false);
          startTransition(async () => {
            try {
              const result = await registerProfessional({
                firstName: form.get("firstName"),
                lastName: form.get("lastName"),
                cpf: form.get("cpf"),
                birthDate: form.get("birthDate"),
                phone: form.get("phone"),
                professionalName: form.get("professionalName"),
                neighborhoods: form.getAll("neighborhoods"),
                email: viewer ? undefined : form.get("email"),
                password: viewer ? undefined : form.get("password"),
              });
              setMessage(result.message);
              setSuccess(result.ok);
              if (result.ok && !result.confirmation) onSuccess();
            } catch {
              setMessage(
                "Não foi possível concluir o cadastro. Tente novamente.",
              );
            }
          });
        }}
      >
        <div className="flex items-start gap-3 rounded-xl bg-mint p-4 text-sm text-forest">
          <BriefcaseBusiness className="mt-0.5 shrink-0" size={20} />
          <p>
            O primeiro mês para divulgar seus serviços é gratuito. Depois, o
            plano profissional custa R$ 80 por mês. Nenhuma cobrança é feita
            neste cadastro.
          </p>
        </div>

        {!viewer && (
          <>
            <button
              type="button"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-line bg-paper px-5 py-2.5 font-bold text-forest transition enabled:hover:-translate-y-px hover:bg-cream disabled:cursor-not-allowed disabled:opacity-60"
              disabled={pending}
              onClick={continueWithGoogle}
            >
              <GoogleIcon />
              Continuar com Google
            </button>
            <div className="flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
              <span>ou cadastre com e-mail</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-bold text-forest">
                E-mail
                <input
                  className={fieldClass}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="voce@exemplo.com"
                />
              </label>
              <label className="grid gap-1.5 text-sm font-bold text-forest">
                Senha
                <input
                  className={fieldClass}
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  placeholder="Pelo menos 8 caracteres"
                />
              </label>
            </div>
          </>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Nome
            <input
              className={fieldClass}
              name="firstName"
              autoComplete="given-name"
              required
              minLength={2}
              maxLength={50}
              defaultValue={viewer?.firstName || nameParts[0] || ""}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Sobrenome
            <input
              className={fieldClass}
              name="lastName"
              autoComplete="family-name"
              required
              minLength={2}
              maxLength={80}
              defaultValue={viewer?.lastName || nameParts.slice(1).join(" ")}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            CPF
            <input
              className={fieldClass}
              name="cpf"
              inputMode="numeric"
              autoComplete="off"
              required
              minLength={11}
              maxLength={14}
              defaultValue={viewer?.cpf}
              placeholder="000.000.000-00"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Data de nascimento
            <input
              className={fieldClass}
              name="birthDate"
              type="date"
              autoComplete="bday"
              required
              min="1926-01-01"
              max={maxBirthDate.toISOString().slice(0, 10)}
              defaultValue={viewer?.birthDate}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Celular com DDD
            <input
              className={fieldClass}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              minLength={10}
              maxLength={15}
              defaultValue={viewer?.phone}
              placeholder="(61) 99999-9999"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Nome exibido aos clientes
            <input
              className={fieldClass}
              name="professionalName"
              required
              minLength={3}
              maxLength={80}
              defaultValue={viewer?.name}
              placeholder="Ex.: Ana Silva"
            />
          </label>
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-2 font-bold text-forest">
            Regiões Administrativas atendidas
          </legend>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
            <span>{selectedRegions.length} selecionadas</span>
            <button
              type="button"
              className="font-bold text-forest transition hover:text-coral-dark"
              onClick={() =>
                setSelectedRegions(
                  selectedRegions.length === neighborhoods.length
                    ? []
                    : [...neighborhoods],
                )
              }
            >
              {selectedRegions.length === neighborhoods.length
                ? "Limpar seleção"
                : "Selecionar todas"}
            </button>
          </div>
          <div className="grid max-h-52 gap-2 overflow-auto rounded-xl border border-line p-3 sm:grid-cols-2">
            {neighborhoods.map((neighborhood) => (
              <label
                className="flex items-center gap-2 text-sm font-bold text-forest"
                key={neighborhood}
              >
                <input
                  className="size-4 accent-coral"
                  name="neighborhoods"
                  type="checkbox"
                  value={neighborhood}
                  checked={selectedRegions.includes(neighborhood)}
                  onChange={(event) =>
                    setSelectedRegions((regions) =>
                      event.target.checked
                        ? [...regions, neighborhood]
                        : regions.filter((region) => region !== neighborhood),
                    )
                  }
                />
                {neighborhood}
              </label>
            ))}
          </div>
        </fieldset>

        {message && (
          <p
            className={`rounded-lg p-3 text-sm ${success ? "bg-[#e6f0e9] text-[#3e6559]" : "bg-[#f9e5df] text-[#7d3e32]"}`}
            role="status"
          >
            {message}
          </p>
        )}
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-coral px-5 py-2.5 font-bold text-white transition enabled:hover:-translate-y-px hover:bg-coral-dark disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending || selectedRegions.length === 0}
        >
          {pending ? "Criando perfil…" : "Criar perfil profissional"}
          {success ? <Check size={18} /> : <ArrowRight size={18} />}
        </button>
        {!viewer && (
          <button
            type="button"
            className="font-bold text-forest transition hover:text-coral-dark"
            onClick={onLogin}
          >
            Já tenho uma conta. Entrar
          </button>
        )}
      </form>
    </Dialog>
  );
}
