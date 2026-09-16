import { z } from "zod";

// Compartilhado pelas validações do navegador e do servidor.
z.config(z.locales.ptBR());

export { z };
