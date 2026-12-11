// Colar personalizável. Os valores têm que bater com
// back-end/src/common/personalizacao.ts.
export const CORRENTES = {
  FEMININA_45: "Feminina — 45 cm",
  MASCULINA_60: "Masculina — 60 cm",
  // Pulseira: só o modelo, sem medida de corrente.
  FEMININO: "Feminino",
  MASCULINO: "Masculino",
} as const;

export type TipoPersonalizacao = "COLAR" | "PULSEIRA";

export const OPCOES_POR_TIPO: Record<
  TipoPersonalizacao,
  (keyof typeof CORRENTES)[]
> = {
  COLAR: ["FEMININA_45", "MASCULINA_60"],
  PULSEIRA: ["FEMININO", "MASCULINO"],
};

export const TAMANHO_MAXIMO_FRASE = 120;

export type Escolha = {
  CORRENTE: keyof typeof CORRENTES;
  ENVIO: "SITE" | "WHATSAPP";
  FRASE?: string;
  FOTO?: string;
};

// Como o pedido devolve o item (o servidor grava o nome da corrente).
export type PersonalizacaoDoPedido = {
  CORRENTE: string;
  ENVIO: "SITE" | "WHATSAPP";
  FRASE?: string;
};

export const linkWhatsApp = (telefone: string, texto: string) => {
  const numero = telefone.replace(/\D/g, "");
  return `https://wa.me/${numero.length <= 11 ? `55${numero}` : numero}?text=${encodeURIComponent(texto)}`;
};

export async function enviarFoto(arquivo: File): Promise<string> {
  const dados = new FormData();
  dados.append("foto", arquivo);
  const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
  const res = await fetch(`${base}/loja/personalizacao/foto`, {
    method: "POST",
    body: dados,
  });
  const corpo = await res.json().catch(() => null);
  if (!res.ok) throw new Error(corpo?.message ?? "Não deu pra enviar a foto.");
  return corpo.chave;
}
