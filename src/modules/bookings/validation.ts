import { z } from "zod";

const serviceType = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]+$/)
  .max(80);
const neighborhood = z.string().trim().min(2).max(80);

export const bookingInput = z.object({
  serviceId: z.uuid(),
  start: z.iso.datetime(),
  neighborhood,
  customerName: z.string().trim().min(3, "Informe seu nome completo.").max(120),
  address: z
    .string()
    .trim()
    .min(8, "Informe o endereço completo, com número.")
    .max(300),
  notes: z.string().trim().max(1000).default(""),
  requestId: z.uuid(),
});

export const professionalProfileInput = z.object({
  name: z.string().trim().min(3).max(80),
  neighborhoods: z.array(neighborhood).min(1).max(100),
});

export const professionalServiceInput = z.object({
  id: z.uuid().nullable(),
  serviceType,
  title: z.string().trim().min(5).max(100),
  bio: z.string().trim().min(20).max(1200),
  price: z.coerce.number().int().min(1000).max(500000),
  duration: z.coerce.number().int().min(30).max(480).multipleOf(30),
});
