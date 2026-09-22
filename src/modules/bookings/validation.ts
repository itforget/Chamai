import { z } from "@/lib/validation";
import {
  customerProfileInput,
  professionalRegistrationInput,
} from "@/modules/accounts/validation";

const serviceType = z
  .string("Escolha um tipo de serviço válido.")
  .trim()
  .regex(/^[a-z0-9_]+$/, "Escolha um tipo de serviço válido.")
  .max(80, "O tipo de serviço deve ter no máximo 80 caracteres.");
const neighborhood = z
  .string("Escolha uma Região Administrativa válida.")
  .trim()
  .min(2, "Escolha uma Região Administrativa válida.")
  .max(80, "A Região Administrativa deve ter no máximo 80 caracteres.");
const address = z
  .string("Informe o endereço completo, com número.")
  .trim()
  .min(8, "Informe o endereço completo, com número.")
  .max(300, "O endereço deve ter no máximo 300 caracteres.");
const notes = z
  .string("Informe observações válidas.")
  .trim()
  .max(1000, "As observações devem ter no máximo 1000 caracteres.")
  .default("");

export const bookingInput = z.object({
  serviceId: z.uuid("Escolha um serviço válido."),
  start: z.iso.datetime("Escolha uma data e um horário válidos."),
  neighborhood,
  customerName: z
    .string("Informe seu nome completo.")
    .trim()
    .min(3, "Informe seu nome completo.")
    .max(120, "O nome completo deve ter no máximo 120 caracteres."),
  customerPhone: customerProfileInput.shape.phone,
  address,
  notes,
  requestId: z.uuid(
    "Não foi possível identificar o agendamento. Tente novamente.",
  ),
  latitude: z.number().finite().gte(-90).lte(90).nullable(),
  longitude: z.number().finite().gte(-180).lte(180).nullable(),
});

export const customerAddressInput = z.object({
  label: z
    .string("Informe um nome para o endereço.")
    .trim()
    .min(2, "O nome do endereço deve ter pelo menos 2 caracteres.")
    .max(40, "O nome do endereço deve ter no máximo 40 caracteres."),
  address,
  neighborhood,
  latitude: z.number().finite().gte(-90).lte(90).nullable(),
  longitude: z.number().finite().gte(-180).lte(180).nullable(),
  notes,
});

export const scheduleWindowsInput = z
  .array(
    z.object({
      weekday: z.number().int().min(0).max(6),
      start: z.number().int().min(0).max(1410).multipleOf(30),
      end: z.number().int().min(30).max(1440).multipleOf(30),
    }),
  )
  .max(14, "Configure no máximo 14 intervalos de atendimento.")
  .refine(
    (windows) =>
      windows.every((window) => window.start < window.end) &&
      windows.every(
        (window, index) =>
          !windows.some(
            (other, otherIndex) =>
              index !== otherIndex &&
              window.weekday === other.weekday &&
              window.start < other.end &&
              other.start < window.end,
          ),
      ),
    "Confira os horários configurados.",
  );

export const professionalProfileInput = professionalRegistrationInput
  .pick({ firstName: true, lastName: true, birthDate: true, phone: true })
  .extend({
    name: z
      .string("Informe o nome exibido aos clientes.")
      .trim()
      .min(3, "O nome exibido aos clientes deve ter pelo menos 3 caracteres.")
      .max(80, "O nome exibido aos clientes deve ter no máximo 80 caracteres."),
  });

export const professionalServiceInput = z.object({
  id: z.uuid("Escolha um serviço válido.").nullable(),
  serviceType,
  title: z
    .string("Informe o título do serviço.")
    .trim()
    .min(5, "O título do serviço deve ter pelo menos 5 caracteres.")
    .max(100, "O título do serviço deve ter no máximo 100 caracteres."),
  bio: z
    .string("Informe a descrição do serviço.")
    .trim()
    .min(20, "A descrição do serviço deve ter pelo menos 20 caracteres.")
    .max(1200, "A descrição do serviço deve ter no máximo 1200 caracteres."),
  price: z.coerce
    .number("Informe um preço válido.")
    .int("Informe o preço em centavos, sem frações.")
    .min(1000, "O preço mínimo do serviço é R$ 10,00.")
    .max(500000, "O preço máximo do serviço é R$ 5.000,00."),
  duration: z.coerce
    .number("Informe uma duração válida.")
    .int("Informe a duração em minutos inteiros.")
    .min(30, "A duração mínima é de 30 minutos.")
    .max(480, "A duração máxima é de 480 minutos (8 horas).")
    .multipleOf(30, "A duração deve ser um múltiplo de 30 minutos."),
  neighborhoods: z
    .array(neighborhood)
    .min(1, "Escolha ao menos uma Região Administrativa.")
    .max(35, "Escolha no máximo 35 Regiões Administrativas.")
    .refine(
      (regions) => new Set(regions).size === regions.length,
      "Remova as Regiões Administrativas repetidas.",
    ),
});
