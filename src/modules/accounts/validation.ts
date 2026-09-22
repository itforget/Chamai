import { z } from "@/lib/validation";

function digits(value: string) {
  return value.replace(/\D/g, "");
}

function validCpf(value: string) {
  const cpf = digits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calculate = (length: number) => {
    const sum = cpf
      .slice(0, length)
      .split("")
      .reduce(
        (total, digit, index) => total + Number(digit) * (length + 1 - index),
        0,
      );
    const result = (sum * 10) % 11;
    return result === 10 ? 0 : result;
  };
  return calculate(9) === Number(cpf[9]) && calculate(10) === Number(cpf[10]);
}

const adultBirthDate = z.iso
  .date("Informe uma data de nascimento válida no formato DD/MM/AAAA.")
  .refine((value) => {
    const birthDate = new Date(`${value}T12:00:00Z`);
    const today = new Date();
    const oldest = new Date(
      Date.UTC(
        today.getUTCFullYear() - 100,
        today.getUTCMonth(),
        today.getUTCDate(),
      ),
    );
    const adult = new Date(
      Date.UTC(
        today.getUTCFullYear() - 18,
        today.getUTCMonth(),
        today.getUTCDate(),
      ),
    );
    return birthDate >= oldest && birthDate <= adult;
  }, "Você precisa ter pelo menos 18 anos.");

export const professionalRegistrationInput = z.object({
  firstName: z
    .string("Informe seu nome.")
    .trim()
    .min(2, "O nome deve ter pelo menos 2 caracteres.")
    .max(50, "O nome deve ter no máximo 50 caracteres."),
  lastName: z
    .string("Informe seu sobrenome.")
    .trim()
    .min(2, "O sobrenome deve ter pelo menos 2 caracteres.")
    .max(80, "O sobrenome deve ter no máximo 80 caracteres."),
  cpf: z
    .string("Informe um CPF válido.")
    .refine(validCpf, "Informe um CPF válido."),
  birthDate: adultBirthDate,
  phone: z
    .string("Informe um celular com DDD.")
    .transform(digits)
    .pipe(z.string().regex(/^\d{10,11}$/, "Informe um celular com DDD.")),
  professionalName: z
    .string("Informe o nome exibido aos clientes.")
    .trim()
    .min(3, "O nome exibido aos clientes deve ter pelo menos 3 caracteres.")
    .max(80, "O nome exibido aos clientes deve ter no máximo 80 caracteres."),
  email: z.email("Informe um e-mail válido.").optional(),
  password: z
    .string("Informe uma senha válida.")
    .min(8, "A senha deve ter pelo menos 8 caracteres.")
    .max(128, "A senha deve ter no máximo 128 caracteres.")
    .optional(),
});

export const customerProfileInput = professionalRegistrationInput.pick({
  firstName: true,
  lastName: true,
  birthDate: true,
  phone: true,
});

export function normalizeCpf(value: string) {
  return digits(value);
}
