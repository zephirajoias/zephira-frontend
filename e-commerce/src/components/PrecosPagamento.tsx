"use client";

import { useLoja } from "@/context/LojaContext";
import {
  formatarPreco,
  parcelasSemJuros,
  precoComDescontoPix,
} from "@/lib/formato";

// Quanto a peça fica em cada forma de pagamento, na página do produto:
// Pix em destaque (quando a loja define desconto), crédito parcelado e
// débito. Parcelas e desconto vêm de Configurações Gerais; o débito é o
// preço à vista. Não inventa juros nem parcela que a loja não configurou.
export function PrecosPagamento({ preco }: { preco: string | number }) {
  const { config } = useLoja();
  const parcelas = parcelasSemJuros(preco, config?.NR_PARCELAS_SEM_JUROS);
  const pix = precoComDescontoPix(preco, config?.VL_DESCONTO_PIX_PERCENTUAL);
  const aVista = formatarPreco(preco);

  return (
    <div className="mt-3 flex flex-col gap-2">
      {pix && (
        <div className="inline-flex w-fit items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5">
          <div className="leading-tight">
            <p className="text-lg font-black text-emerald-700">{pix.valor}</p>
            <p className="text-xs font-semibold text-emerald-700">
              no Pix, o jeito mais barato
            </p>
          </div>
          <span className="rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-black text-white">
            -{pix.percentual.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
          </span>
        </div>
      )}
      <ul className="text-sm font-medium text-slate-500 leading-relaxed">
        <li>
          <span className="font-bold text-slate-600">No crédito: </span>
          {parcelas
            ? `até ${parcelas.vezes}x de ${parcelas.valor} sem juros`
            : `${aVista} à vista`}
        </li>
        <li>
          <span className="font-bold text-slate-600">No débito: </span>
          {aVista} à vista
        </li>
      </ul>
    </div>
  );
}
