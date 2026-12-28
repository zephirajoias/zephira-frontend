"use client";

import { Modal } from "@/components/ui/Modal";
import api from "@/lib/api";
import {
  acharCabecalho,
  CAMPOS,
  Celula,
  lerArquivo,
  LinhaEnvio,
  mapaAutomatico,
  montarLinhas,
  novoLote,
  TAMANHO_DA_LEVA,
  Tabela,
} from "@/lib/planilha-vendas";
import { toast } from "@/lib/toast";
import { useState } from "react";

interface Props {
  aberto: boolean;
  onClose: () => void;
  onImportado: () => void;
}

interface Resultado {
  recebidas: number;
  inseridas: number;
  jaImportadas: number;
  erros: { linha: number | null; motivo: string }[];
}

const somar = (a: Resultado, b: Resultado): Resultado => ({
  recebidas: a.recebidas + b.recebidas,
  inseridas: a.inseridas + b.inseridas,
  jaImportadas: a.jaImportadas + b.jaImportadas,
  erros: [...a.erros, ...b.erros],
});

const ZERO: Resultado = { recebidas: 0, inseridas: 0, jaImportadas: 0, erros: [] };

export function ImportarVendasModal({ aberto, onClose, onImportado }: Props) {
  const [tabela, setTabela] = useState<Tabela | null>(null);
  const [nomeArquivo, setNomeArquivo] = useState("");
  const [cabecalhoEm, setCabecalhoEm] = useState(0);
  const [mapa, setMapa] = useState<Record<string, number | null>>({});
  const [conferencia, setConferencia] = useState<Resultado | null>(null);
  const [final, setFinal] = useState<Resultado | null>(null);
  const [lote, setLote] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cabecalho: Celula[] = tabela?.[cabecalhoEm] ?? [];

  const fechar = () => {
    if (ocupado) return;
    setTabela(null);
    setNomeArquivo("");
    setConferencia(null);
    setFinal(null);
    setLote("");
    onClose();
  };

  const escolherArquivo = async (arquivo?: File) => {
    if (!arquivo) return;
    setOcupado("Lendo arquivo...");
    try {
      const t = await lerArquivo(arquivo);
      if (t.length < 2) throw new Error("O arquivo está vazio.");
      const cab = acharCabecalho(t);
      setTabela(t);
      setNomeArquivo(arquivo.name);
      setCabecalhoEm(cab);
      setMapa(mapaAutomatico(t[cab]));
      setConferencia(null);
      setFinal(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não consegui ler o arquivo.");
    } finally {
      setOcupado(null);
    }
  };

  const faltaObrigatorio = CAMPOS.filter(
    (c) => c.obrigatorio && (mapa[c.chave] ?? null) === null,
  );

  const enviar = async (linhas: LinhaEnvio[], simular: boolean, loteDoEnvio: string) => {
    let total = ZERO;
    for (let i = 0; i < linhas.length; i += TAMANHO_DA_LEVA) {
      const leva = linhas.slice(i, i + TAMANHO_DA_LEVA);
      setOcupado(
        `${simular ? "Conferindo" : "Importando"} ${Math.min(i + leva.length, linhas.length)} de ${linhas.length}...`,
      );
      const res = await api.post<Resultado>(
        `admin/vendas-presenciais/importar${simular ? "?simular=1" : ""}`,
        { lote: loteDoEnvio, linhas: leva },
      );
      total = somar(total, res.data);
    }
    return total;
  };

  const conferir = async () => {
    if (!tabela) return;
    try {
      const linhas = montarLinhas(tabela, cabecalhoEm, mapa);
      setConferencia(await enviar(linhas, true, novoLote()));
    } catch (e: any) {
      toast.error(e?.response?.data?.message?.toString?.() || "Erro ao conferir a planilha.");
    } finally {
      setOcupado(null);
    }
  };

  const importar = async () => {
    if (!tabela) return;
    const novo = novoLote();
    try {
      const linhas = montarLinhas(tabela, cabecalhoEm, mapa);
      setLote(novo);
      const r = await enviar(linhas, false, novo);
      setFinal(r);
      toast.success(`${r.inseridas} vendas importadas.`);
      onImportado();
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message?.toString?.() ||
          "A importação parou no meio. Dá pra desfazer o que entrou.",
      );
      // Parou no meio: o que já entrou fica no lote e dá pra desfazer.
      setFinal((atual) => atual ?? { ...ZERO });
    } finally {
      setOcupado(null);
    }
  };

  const desfazer = async () => {
    if (!lote) return;
    if (!window.confirm("Apagar todas as vendas desta importação?")) return;
    setOcupado("Desfazendo...");
    try {
      const r = await api.delete<{ removidas: number }>(
        `admin/vendas-presenciais/importacoes/${lote}`,
      );
      toast.success(`${r.data.removidas} vendas removidas.`);
      setFinal(null);
      setLote("");
      onImportado();
    } catch {
      toast.error("Não consegui desfazer.");
    } finally {
      setOcupado(null);
    }
  };

  const linhasDeDados = tabela ? tabela.length - cabecalhoEm - 1 : 0;
  const previa = tabela?.slice(cabecalhoEm + 1, cabecalhoEm + 6) ?? [];

  return (
    <Modal isOpen={aberto} onClose={fechar} panelClassName="max-w-4xl max-h-[92vh]">
      <div className="px-6 py-5 border-b border-gray-100 dark:border-white/5">
        <h3 className="text-lg font-black text-slate-900 dark:text-white">
          Importar planilha de vendas
        </h3>
        <p className="text-xs text-slate-500">
          Aceita .xlsx e .csv. Nada é gravado antes de você conferir. Importar
          o histórico não mexe no estoque.
        </p>
      </div>

      <div className="p-6 overflow-y-auto space-y-5">
        {!tabela && (
          <label className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 dark:border-white/10 p-10 text-center cursor-pointer hover:border-[#11d4c4]">
            <span className="material-symbols-outlined text-4xl text-slate-400">
              upload_file
            </span>
            <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
              Escolher a planilha
            </span>
            <input
              type="file"
              accept=".xlsx,.csv,.txt"
              className="hidden"
              onChange={(e) => escolherArquivo(e.target.files?.[0])}
            />
          </label>
        )}

        {tabela && !final && (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              <strong>{nomeArquivo}</strong>: {linhasDeDados} linhas de dados.
              Confira se cada campo está ligado à coluna certa.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CAMPOS.map((campo) => (
                <div key={campo.chave} className="space-y-1">
                  <label
                    htmlFor={`campo-${campo.chave}`}
                    className="text-[10px] font-black uppercase tracking-widest text-slate-400"
                  >
                    {campo.rotulo}
                    {campo.obrigatorio && " *"}
                  </label>
                  <select
                    id={`campo-${campo.chave}`}
                    value={mapa[campo.chave] ?? ""}
                    onChange={(e) => {
                      setConferencia(null);
                      setMapa({
                        ...mapa,
                        [campo.chave]: e.target.value === "" ? null : Number(e.target.value),
                      });
                    }}
                    className="w-full h-10 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-black/20 px-3 text-sm"
                  >
                    <option value="">(não usar)</option>
                    {cabecalho.map((c, i) => (
                      <option key={i} value={i}>
                        {c === null ? `Coluna ${i + 1}` : String(c)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-white/5">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-white/5">
                  <tr>
                    {cabecalho.map((c, i) => (
                      <th key={i} className="p-2 text-left font-black text-slate-500">
                        {c === null ? "" : String(c)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previa.map((l, i) => (
                    <tr key={i} className="border-t border-slate-100 dark:border-white/5">
                      {cabecalho.map((_, j) => (
                        <td key={j} className="p-2 whitespace-nowrap">
                          {l[j] === null || l[j] === undefined ? "" : String(l[j])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {faltaObrigatorio.length > 0 && (
              <p className="text-xs font-bold text-amber-600">
                Falta ligar: {faltaObrigatorio.map((c) => c.rotulo).join(", ")}.
              </p>
            )}

            {conferencia && (
              <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-4 text-sm space-y-2">
                <p>
                  <strong className="text-emerald-600">{conferencia.inseridas}</strong>{" "}
                  vendas vão entrar
                  {conferencia.jaImportadas > 0 && (
                    <>
                      , <strong>{conferencia.jaImportadas}</strong> já estão no
                      sistema e serão puladas
                    </>
                  )}
                  {conferencia.erros.length > 0 && (
                    <>
                      , <strong className="text-red-600">{conferencia.erros.length}</strong>{" "}
                      linhas com problema (não entram)
                    </>
                  )}
                  .
                </p>
                {conferencia.erros.length > 0 && (
                  <ul className="max-h-32 overflow-y-auto text-xs text-red-600 space-y-0.5">
                    {conferencia.erros.slice(0, 50).map((e, i) => (
                      <li key={i}>
                        Linha {e.linha ?? "?"}: {e.motivo}
                      </li>
                    ))}
                    {conferencia.erros.length > 50 && (
                      <li>... e mais {conferencia.erros.length - 50}.</li>
                    )}
                  </ul>
                )}
              </div>
            )}
          </>
        )}

        {final && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/10 p-4 text-sm space-y-3">
            <p className="font-bold text-emerald-700 dark:text-emerald-400">
              Importação concluída: {final.inseridas} vendas entraram
              {final.jaImportadas > 0 && `, ${final.jaImportadas} já existiam`}
              {final.erros.length > 0 && `, ${final.erros.length} linhas com problema`}.
            </p>
            {final.erros.length > 0 && (
              <ul className="max-h-32 overflow-y-auto text-xs text-red-600 space-y-0.5">
                {final.erros.slice(0, 50).map((e, i) => (
                  <li key={i}>
                    Linha {e.linha ?? "?"}: {e.motivo}
                  </li>
                ))}
              </ul>
            )}
            <button
              onClick={desfazer}
              disabled={!!ocupado}
              className="text-xs font-bold text-red-600 underline disabled:opacity-50"
            >
              Desfazer esta importação
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-gray-100 dark:border-white/5">
        <span className="text-xs text-slate-500">{ocupado}</span>
        <div className="flex gap-3">
          <button
            onClick={fechar}
            disabled={!!ocupado}
            className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-sm font-bold disabled:opacity-50"
          >
            {final ? "Fechar" : "Cancelar"}
          </button>
          {tabela && !final && (
            <>
              <button
                onClick={conferir}
                disabled={!!ocupado || faltaObrigatorio.length > 0}
                className="px-5 py-2.5 rounded-xl border border-[#11d4c4] text-[#0c9e92] text-sm font-bold disabled:opacity-50"
              >
                Conferir
              </button>
              <button
                onClick={importar}
                disabled={
                  !!ocupado || !conferencia || conferencia.inseridas === 0
                }
                className="px-5 py-2.5 rounded-xl bg-[#11d4c4] text-[#0f1715] text-sm font-black disabled:opacity-40"
              >
                Importar {conferencia ? conferencia.inseridas : ""} vendas
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
