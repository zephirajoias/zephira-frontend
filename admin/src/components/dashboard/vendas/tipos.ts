export interface Venda {
  CD_VENDA: number;
  DT_VENDA: string | null;
  NM_CLIENTE: string | null;
  NM_PRODUTO: string;
  DS_CODIGO: string | null;
  CD_VARIACAO: number | null;
  BL_BAIXOU_ESTOQUE: string;
  QT_ITEM: number;
  VL_UNITARIO: string | null;
  VL_TOTAL: string;
  NR_PARCELAS: number;
  TP_PAGAMENTO: string | null;
  TP_SITUACAO: string;
  DS_OBSERVACAO: string | null;
  TP_ORIGEM: string;
}

export const SITUACOES: Record<string, { rotulo: string; classe: string }> = {
  RECEBIDO: { rotulo: "Recebido", classe: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" },
  PENDENTE: { rotulo: "Pendente", classe: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  TROCA: { rotulo: "Troca", classe: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  CANCELADA: { rotulo: "Cancelada", classe: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" },
};

export const PAGAMENTOS: Record<string, string> = {
  DINHEIRO: "Dinheiro",
  PIX: "Pix",
  CREDITO: "Cartão de crédito",
  DEBITO: "Cartão de débito",
  OUTRO: "Outro",
};

export const dinheiro = (v: number | string | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(v ?? 0),
  );

// A API manda a data como "2025-03-01T00:00:00.000Z". Corta no texto, sem
// converter fuso, pra o dia nunca andar.
export const dataCurta = (iso: string | null) => {
  if (!iso) return "sem data";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
};

export const hojeISO = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bahia" }).format(new Date());
