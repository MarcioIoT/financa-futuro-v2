import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { deleteLancamentoRow, listLancamentos, saveLancamento, updateLancamentoRow } from "./sheets.server";

export const getLancamentos = createServerFn({ method: "GET" }).handler(async () => listLancamentos());

const schema = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tipo: z.enum(["Ganho", "Despesa Fixa", "Despesa Variável"]),
  categoria: z.string().trim().min(1).max(80),
  descricao: z.string().trim().max(140),
  valor: z.number().positive().max(100_000_000),
  pagamento: z.string().trim().max(40).default(""),
  classificacao: z.string().trim().max(40).default(""),
});

export const addLancamento = createServerFn({ method: "POST" })
  .inputValidator((d) => schema.parse(d))
  .handler(async ({ data }) => {
    const mes = Number(data.data.slice(5, 7));
    const ano = Number(data.data.slice(0, 4));
    return saveLancamento({ ...data, mes, ano });
  });

export const updateLancamento = createServerFn({ method: "POST" })
  .inputValidator((d) => schema.extend({ id: z.string().trim().min(1).max(40) }).parse(d))
  .handler(async ({ data }) => {
    const mes = Number(data.data.slice(5, 7));
    const ano = Number(data.data.slice(0, 4));
    return updateLancamentoRow({ ...data, mes, ano });
  });

export const deleteLancamento = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().trim().min(1).max(40) }).parse(d))
  .handler(async ({ data }) => deleteLancamentoRow(data.id));
