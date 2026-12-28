import Papa from "papaparse";
import { readSheet } from "read-excel-file/browser";

// Leitura da planilha de vendas no navegador. Aqui só se lê o arquivo e se
// liga cada coluna a um campo; quem limpa e valida cada valor é a API
// (back-end/src/common/vendas-planilha.ts).

export type Celula = string | number | boolean | null;
export type Tabela = Celula[][];

export interface CampoVenda {
  chave: string;
  rotulo: string;
  obrigatorio?: boolean;
  // Nomes de coluna (sem acento, minúsculos) que ligam sozinhos.
  dicas: string[];
}

export const CAMPOS: CampoVenda[] = [
  { chave: "produto", rotulo: "Produto", obrigatorio: true, dicas: ["produto", "descricao", "item", "peca"] },
  { chave: "valorTotal", rotulo: "Valor total", obrigatorio: true, dicas: ["valor total", "total", "valor"] },
  { chave: "data", rotulo: "Data", dicas: ["data", "data da venda", "data venda"] },
  { chave: "cliente", rotulo: "Cliente", dicas: ["cliente", "nome"] },
  { chave: "codigo", rotulo: "Código", dicas: ["codigo", "cod", "sku"] },
  { chave: "qtd", rotulo: "Quantidade", dicas: ["qtd", "quantidade", "qt"] },
  { chave: "valorUnitario", rotulo: "Valor unitário", dicas: ["valor unitario", "unitario", "preco unitario"] },
  { chave: "parcelas", rotulo: "Parcelas", dicas: ["parcelas"] },
  { chave: "status", rotulo: "Status (Recebido/Pendente/Troca)", dicas: ["status"] },
  { chave: "formaSituacao", rotulo: "Forma / Situação (Pago/A Pagar)", dicas: ["forma situacao", "situacao", "forma"] },
  { chave: "pagamento", rotulo: "Forma de pagamento (Pix, Dinheiro...)", dicas: ["forma de pagamento", "pagamento"] },
  { chave: "mes", rotulo: "Mês", dicas: ["mes"] },
  { chave: "ano", rotulo: "Ano", dicas: ["ano"] },
  { chave: "observacao", rotulo: "Observações", dicas: ["observacoes", "observacao", "obs"] },
  { chave: "id", rotulo: "ID da linha na planilha", dicas: ["id", "n", "numero"] },
];

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const limpar = (s: string) =>
  semAcento(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Excel salvando CSV em português costuma usar Windows-1252, não UTF-8.
function decodificar(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

function cru(c: unknown): Celula {
  if (c === null || c === undefined) return null;
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  if (typeof c === "number" || typeof c === "boolean") return c;
  const s = String(c).trim();
  return s === "" ? null : s;
}

export async function lerArquivo(arquivo: File): Promise<Tabela> {
  const nome = arquivo.name.toLowerCase();
  let linhas: unknown[][];

  if (nome.endsWith(".xlsx")) {
    linhas = (await readSheet(arquivo)) as unknown[][];
  } else if (nome.endsWith(".csv") || nome.endsWith(".txt")) {
    const texto = decodificar(await arquivo.arrayBuffer());
    linhas = Papa.parse<string[]>(texto, { skipEmptyLines: true }).data;
  } else {
    throw new Error("Use um arquivo .xlsx ou .csv.");
  }

  return linhas
    .map((l) => l.map(cru))
    .filter((l) => l.some((c) => c !== null));
}

/** A linha de cabeçalho é a primeira (entre as 10 primeiras) com 3+ colunas preenchidas. */
export function acharCabecalho(tabela: Tabela): number {
  const i = tabela.slice(0, 10).findIndex(
    (l) => l.filter((c) => c !== null).length >= 3,
  );
  return i < 0 ? 0 : i;
}

/** Liga cada campo à coluna de mesmo nome. Devolve campo -> índice da coluna. */
export function mapaAutomatico(cabecalho: Celula[]): Record<string, number | null> {
  const nomes = cabecalho.map((c) => (c === null ? "" : limpar(String(c))));
  const usadas = new Set<number>();
  const mapa: Record<string, number | null> = {};

  for (const campo of CAMPOS) {
    let achou: number | null = null;
    for (const dica of campo.dicas) {
      const i = nomes.findIndex((n, idx) => n === dica && !usadas.has(idx));
      if (i >= 0) {
        achou = i;
        break;
      }
    }
    if (achou !== null) usadas.add(achou);
    mapa[campo.chave] = achou;
  }
  return mapa;
}

export type LinhaEnvio = Record<string, Celula>;

/** Linhas de dados no formato que a API espera (`linha` = número na planilha). */
export function montarLinhas(
  tabela: Tabela,
  cabecalhoEm: number,
  mapa: Record<string, number | null>,
): LinhaEnvio[] {
  const saida: LinhaEnvio[] = [];
  for (let i = cabecalhoEm + 1; i < tabela.length; i++) {
    const origem = tabela[i];
    const linha: LinhaEnvio = { linha: i - cabecalhoEm };
    for (const campo of CAMPOS) {
      const col = mapa[campo.chave];
      linha[campo.chave] = col === null || col === undefined ? null : (origem[col] ?? null);
    }
    saida.push(linha);
  }
  return saida;
}

export const TAMANHO_DA_LEVA = 150;

export function novoLote(): string {
  const aleatorio = Math.random().toString(36).slice(2, 8);
  return `imp-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${aleatorio}`;
}
