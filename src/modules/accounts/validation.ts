import { z } from "zod";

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

const adultBirthDate = z.iso.date().refine((value) => {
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
  firstName: z.string().trim().min(2).max(50),
  lastName: z.string().trim().min(2).max(80),
  cpf: z.string().refine(validCpf, "Informe um CPF válido."),
  birthDate: adultBirthDate,
  phone: z
    .string()
    .transform(digits)
    .pipe(z.string().regex(/^\d{10,11}$/, "Informe um celular com DDD.")),
  professionalName: z.string().trim().min(3).max(80),
  neighborhoods: z.array(z.string().trim().min(2).max(80)).min(1).max(100),
  email: z.email().optional(),
  password: z.string().min(8).max(128).optional(),
});

export function normalizeCpf(value: string) {
  return digits(value);
}
