"use client";

import { ImportarVendasModal } from "@/components/dashboard/vendas/ImportarVendasModal";
import {
  dataCurta,
  dinheiro,
  PAGAMENTOS,
  SITUACOES,
  Venda,
} from "@/components/dashboard/vendas/tipos";
import { VendaFormModal } from "@/components/dashboard/vendas/VendaFormModal";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { useCallback, useEffect, useState } from "react";

interface Totais {
  recebido: number;
  pendente: number;
  trocas: number;
  cancelado: number;
}
interface Pagina {
  data: Venda[];
  totais: Totais;
  meta: { total: number; page: number; totalPages: number };
}
interface MesResumo {
  mes: string;
  pedidos_online: number;
  online: number;
  vendas_presenciais: number;
  presencial: number;
  pendente: number;
  trocas: number;
}
interface Resumo {
  meses: MesResumo[];
  semData: { vendas: number; valor: number };
}

const CAMPO =
  "pl-4 pr-8 py-2.5 bg-slate-50 dark:bg-white/5 border-none rounded-xl text-sm font-semibold focus:ring-2 focus:ring-[#11d4c4]/20";

const nomeDoMes = (aaaamm: string) => {
  const [a, m] = aaaamm.split("-");
  const nomes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${nomes[Number(m) - 1]}/${a}`;
};

export default function VendasPage() {
  const [aba, setAba] = useState<"presenciais" | "resumo">("presenciais");

  const [pagina, setPagina] = useState<Pagina | null>(null);
  const [numero, setNumero] = useState(1);
  const [q, setQ] = useState("");
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState("");
  const [origem, setOrigem] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [carregando, setCarregando] = useState(true);

  const [resumo, setResumo] = useState<Resumo | null>(null);

  const [formAberto, setFormAberto] = useState(false);
  const [emEdicao, setEmEdicao] = useState<Venda | null>(null);
  const [importando, setImportando] = useState(false);

  // Espera o usuário parar de digitar antes de buscar.
  useEffect(() => {
    const t = setTimeout(() => {
      setBusca(q);
      setNumero(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const r = await api.get<Pagina>("admin/vendas-presenciais", {
        params: {
          page: numero,
          limit: 25,
          q: busca || undefined,
          situacao: situacao || undefined,
          origem: origem || undefined,
          de: de || undefined,
          ate: ate || undefined,
        },
      });
      setPagina(r.data);
    } catch {
      toast.error("Não consegui carregar as vendas.");
    } finally {
      setCarregando(false);
    }
  }, [numero, busca, situacao, origem, de, ate]);

  const carregarResumo = useCallback(async () => {
    try {
      const r = await api.get<Resumo>("admin/vendas-presenciais/resumo");
      setResumo(r.data);
    } catch {
      toast.error("Não consegui carregar o resumo.");
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    if (aba === "resumo") carregarResumo();
  }, [aba, carregarResumo]);

  const atualizarTudo = () => {
    carregar();
    if (aba === "resumo") carregarResumo();
  };

  const mudarFiltro = (fn: () => void) => {
    fn();
    setNumero(1);
  };

  const marcarRecebido = async (v: Venda) => {
    try {
      await api.put(`admin/vendas-presenciais/${v.CD_VENDA}`, { TP_SITUACAO: "RECEBIDO" });
      toast.success("Marcada como recebida.");
      carregar();
    } catch {
      toast.error("Não consegui atualizar.");
    }
  };

  const excluir = async (v: Venda) => {
    const devolve = v.BL_BAIXOU_ESTOQUE === "S";
    const ok = window.confirm(
      `Excluir a venda de "${v.NM_PRODUTO}"?${devolve ? " A peça volta pro estoque." : ""}`,
    );
    if (!ok) return;
    try {
      await api.delete(`admin/vendas-presenciais/${v.CD_VENDA}`);
      toast.success("Venda excluída.");
      carregar();
    } catch {
      toast.error("Não consegui excluir.");
    }
  };

  const totais = pagina?.totais;

  return (
    <div className="max-w-[1600px] mx-auto flex flex-col gap-6 pb-10">
      <VendaFormModal
        aberto={formAberto}
        venda={emEdicao}
        onClose={() => setFormAberto(false)}
        onSalvo={atualizarTudo}
      />
      <ImportarVendasModal
        aberto={importando}
        onClose={() => setImportando(false)}
        onImportado={atualizarTudo}
      />

      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Vendas
          </h2>
          <p className="text-slate-500 dark:text-slate-400">
            Vendas presenciais e histórico, junto com os pedidos do site.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setImportando(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-sm font-bold shadow-sm"
          >
            <span className="material-symbols-outlined text-lg">upload_file</span>
            Importar planilha
          </button>
          <button
            onClick={() => {
              setEmEdicao(null);
              setFormAberto(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#11d4c4] text-[#0f1715] rounded-xl text-sm font-black shadow-lg shadow-[#11d4c4]/20"
          >
            <span className="material-symbols-outlined text-lg">add</span>
            Nova venda
          </button>
        </div>
      </header>

      <div className="flex gap-2 border-b border-slate-200 dark:border-white/10">
        {(
          [
            ["presenciais", "Vendas presenciais"],
            ["resumo", "Resumo: online + presencial"],
          ] as const
        ).map(([chave, rotulo]) => (
          <button
            key={chave}
            onClick={() => setAba(chave)}
            className={cn(
              "px-4 py-2.5 text-sm font-bold border-b-2 -mb-px transition-colors",
              aba === chave
                ? "border-[#11d4c4] text-slate-900 dark:text-white"
                : "border-transparent text-slate-400 hover:text-slate-600",
            )}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {aba === "presenciais" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              ["Recebido", totais?.recebido, "text-emerald-600"],
              ["A receber", totais?.pendente, "text-amber-600"],
              ["Trocas", totais?.trocas, "text-blue-600"],
            ].map(([titulo, valor, cor]) => (
              <div
                key={titulo as string}
                className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-[#102220] p-5"
              >
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  {titulo as string} (filtro atual)
                </p>
                <p className={cn("text-2xl font-black mt-1", cor as string)}>
                  {dinheiro(valor as number | undefined)}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-col lg:flex-row gap-4 p-4 bg-white dark:bg-[#102220] rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm">
            <div className="relative flex-1">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xl">
                search
              </span>
              <input
                type="text"
                aria-label="Buscar venda"
                placeholder="Buscar por cliente, produto ou código..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-white/5 border-none rounded-xl text-sm"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Situação"
                className={CAMPO}
                value={situacao}
                onChange={(e) => mudarFiltro(() => setSituacao(e.target.value))}
              >
                <option value="">Todas as situações</option>
                {Object.entries(SITUACOES).map(([k, v]) => (
                  <option key={k} value={k}>{v.rotulo}</option>
                ))}
              </select>
              <select
                aria-label="Origem"
                className={CAMPO}
                value={origem}
                onChange={(e) => mudarFiltro(() => setOrigem(e.target.value))}
              >
                <option value="">Lançadas e importadas</option>
                <option value="MANUAL">Só lançadas aqui</option>
                <option value="IMPORTACAO">Só importadas</option>
              </select>
              <div className="flex items-center gap-2 bg-slate-50 dark:bg-white/5 px-3 py-1 rounded-xl">
                <input type="date" aria-label="De" className="bg-transparent border-none text-xs p-1" value={de} onChange={(e) => mudarFiltro(() => setDe(e.target.value))} />
                <span className="text-slate-300">|</span>
                <input type="date" aria-label="Até" className="bg-transparent border-none text-xs p-1" value={ate} onChange={(e) => mudarFiltro(() => setAte(e.target.value))} />
              </div>
              <button
                onClick={() => {
                  setQ(""); setSituacao(""); setOrigem(""); setDe(""); setAte(""); setNumero(1);
                }}
                className="px-3 py-2.5 text-sm font-bold text-slate-500 hover:text-red-500"
              >
                Limpar
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#102220] rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/50 dark:bg-white/5 border-b border-slate-100 dark:border-white/5">
                    {["Data", "Cliente", "Produto", "Pagamento", "Total", "Situação", ""].map((h, i) => (
                      <th key={i} className={cn("p-4 text-[10px] font-black uppercase tracking-widest text-slate-400", h === "Total" && "text-right")}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {carregando && !pagina && (
                    <tr><td colSpan={7} className="p-10 text-center text-sm text-slate-400">Carregando...</td></tr>
                  )}
                  {pagina && pagina.data.length === 0 && (
                    <tr><td colSpan={7} className="p-10 text-center text-sm text-slate-400">Nenhuma venda encontrada.</td></tr>
                  )}
                  {pagina?.data.map((v) => {
                    const s = SITUACOES[v.TP_SITUACAO] ?? SITUACOES.RECEBIDO;
                    return (
                      <tr key={v.CD_VENDA} className="hover:bg-slate-50/60 dark:hover:bg-white/5">
                        <td className="p-4 text-sm whitespace-nowrap">{dataCurta(v.DT_VENDA)}</td>
                        <td className="p-4 text-sm font-semibold">{v.NM_CLIENTE ?? "—"}</td>
                        <td className="p-4 text-sm">
                          {v.NM_PRODUTO}
                          {v.DS_CODIGO && <span className="block text-xs text-slate-400">{v.DS_CODIGO}</span>}
                          {v.TP_ORIGEM === "IMPORTACAO" && <span className="block text-[10px] font-bold uppercase text-slate-300">importada</span>}
                        </td>
                        <td className="p-4 text-sm text-slate-500">
                          {v.TP_PAGAMENTO ? PAGAMENTOS[v.TP_PAGAMENTO] : "—"}
                          {v.NR_PARCELAS > 1 && ` · ${v.NR_PARCELAS}x`}
                        </td>
                        <td className={cn("p-4 text-sm font-bold text-right whitespace-nowrap", Number(v.VL_TOTAL) < 0 && "text-blue-600")}>
                          {dinheiro(v.VL_TOTAL)}
                        </td>
                        <td className="p-4">
                          <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-black", s.classe)}>{s.rotulo}</span>
                        </td>
                        <td className="p-4 text-right whitespace-nowrap">
                          {v.TP_SITUACAO === "PENDENTE" && (
                            <button onClick={() => marcarRecebido(v)} title="Marcar como recebido" className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg">
                              <span className="material-symbols-outlined text-lg">check_circle</span>
                            </button>
                          )}
                          <button onClick={() => { setEmEdicao(v); setFormAberto(true); }} title="Editar" className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg">
                            <span className="material-symbols-outlined text-lg">edit</span>
                          </button>
                          <button onClick={() => excluir(v)} title="Excluir" className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                            <span className="material-symbols-outlined text-lg">delete</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {pagina && (
              <div className="flex items-center justify-between p-4 border-t border-slate-100 dark:border-white/5 text-sm text-slate-500">
                <span>{pagina.meta.total} vendas</span>
                <div className="flex items-center gap-2">
                  <button disabled={numero <= 1} onClick={() => setNumero(numero - 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 font-bold disabled:opacity-40">Anterior</button>
                  <span>Página {pagina.meta.page} de {Math.max(pagina.meta.totalPages, 1)}</span>
                  <button disabled={numero >= pagina.meta.totalPages} onClick={() => setNumero(numero + 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 font-bold disabled:opacity-40">Próxima</button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {aba === "resumo" && (
        <div className="bg-white dark:bg-[#102220] rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 dark:bg-white/5 border-b border-slate-100 dark:border-white/5">
                  {["Mês", "Site (pedidos pagos)", "Presencial (recebido)", "Total", "A receber", "Trocas"].map((h, i) => (
                    <th key={h} className={cn("p-4 text-[10px] font-black uppercase tracking-widest text-slate-400", i > 0 && "text-right")}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {!resumo && (
                  <tr><td colSpan={6} className="p-10 text-center text-sm text-slate-400">Carregando...</td></tr>
                )}
                {resumo?.meses.map((m) => (
                  <tr key={m.mes}>
                    <td className="p-4 text-sm font-bold">{nomeDoMes(m.mes)}</td>
                    <td className="p-4 text-sm text-right">{dinheiro(m.online)}<span className="block text-xs text-slate-400">{m.pedidos_online} pedidos</span></td>
                    <td className="p-4 text-sm text-right">{dinheiro(m.presencial)}<span className="block text-xs text-slate-400">{m.vendas_presenciais} vendas</span></td>
                    <td className="p-4 text-sm text-right font-black">{dinheiro(m.online + m.presencial)}</td>
                    <td className="p-4 text-sm text-right text-amber-600">{dinheiro(m.pendente)}</td>
                    <td className="p-4 text-sm text-right text-blue-600">{dinheiro(m.trocas)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="p-4 text-xs text-slate-500 border-t border-slate-100 dark:border-white/5">
            Site: pedidos pagos, enviados ou entregues, pelo mês em que foram feitos. Presencial: só vendas recebidas.
            Trocas e valores a receber ficam separados e não entram no total.
            {resumo && resumo.semData.vendas > 0 &&
              ` Há ${resumo.semData.vendas} vendas recebidas sem data (${dinheiro(resumo.semData.valor)}), que não aparecem por mês.`}
          </p>
        </div>
      )}
    </div>
  );
}
