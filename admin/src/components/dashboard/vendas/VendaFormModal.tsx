"use client";

import { Modal } from "@/components/ui/Modal";
import api from "@/lib/api";
import { toast } from "@/lib/toast";
import { useEffect, useRef, useState } from "react";
import { dinheiro, hojeISO, PAGAMENTOS, Venda } from "./tipos";

interface PecaDoCatalogo {
  CD_VARIACAO: number;
  NM_PRODUTO: string;
  DS_TAMANHO: string;
  DS_CODIGO: string;
  QT_ESTOQUE: number;
  VL_UNITARIO: number;
}

interface Props {
  aberto: boolean;
  venda: Venda | null; // null = nova venda
  onClose: () => void;
  onSalvo: () => void;
}

const CAMPO =
  "w-full h-11 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-black/20 px-4 text-sm outline-none focus:ring-2 focus:ring-[#11d4c4]/30";
const ROTULO =
  "text-[10px] font-black uppercase tracking-widest text-slate-400";

export function VendaFormModal({ aberto, venda, onClose, onSalvo }: Props) {
  const editando = venda !== null;

  const [data, setData] = useState(hojeISO());
  const [cliente, setCliente] = useState("");
  const [produto, setProduto] = useState("");
  const [codigo, setCodigo] = useState("");
  const [qtd, setQtd] = useState("1");
  const [total, setTotal] = useState("");
  const [parcelas, setParcelas] = useState("1");
  const [pagamento, setPagamento] = useState("");
  const [situacao, setSituacao] = useState("RECEBIDO");
  const [obs, setObs] = useState("");
  const [peca, setPeca] = useState<PecaDoCatalogo | null>(null);
  const [baixar, setBaixar] = useState(true);
  const [busca, setBusca] = useState("");
  const [achadas, setAchadas] = useState<PecaDoCatalogo[]>([]);
  const [salvando, setSalvando] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setPeca(null);
    setBusca("");
    setAchadas([]);
    setBaixar(true);
    if (venda) {
      setData(venda.DT_VENDA ? venda.DT_VENDA.slice(0, 10) : "");
      setCliente(venda.NM_CLIENTE ?? "");
      setProduto(venda.NM_PRODUTO);
      setCodigo(venda.DS_CODIGO ?? "");
      setQtd(String(venda.QT_ITEM));
      setTotal(String(Number(venda.VL_TOTAL)));
      setParcelas(String(venda.NR_PARCELAS));
      setPagamento(venda.TP_PAGAMENTO ?? "");
      setSituacao(venda.TP_SITUACAO);
      setObs(venda.DS_OBSERVACAO ?? "");
    } else {
      setData(hojeISO());
      setCliente("");
      setProduto("");
      setCodigo("");
      setQtd("1");
      setTotal("");
      setParcelas("1");
      setPagamento("");
      setSituacao("RECEBIDO");
      setObs("");
    }
  }, [aberto, venda]);

  const buscarPeca = (texto: string) => {
    setBusca(texto);
    if (temporizador.current) clearTimeout(temporizador.current);
    if (texto.trim().length < 2) {
      setAchadas([]);
      return;
    }
    temporizador.current = setTimeout(async () => {
      try {
        const r = await api.get<PecaDoCatalogo[]>("admin/vendas-presenciais/catalogo", {
          params: { q: texto.trim() },
        });
        setAchadas(r.data);
      } catch {
        setAchadas([]);
      }
    }, 300);
  };

  const escolherPeca = (p: PecaDoCatalogo) => {
    setPeca(p);
    setProduto(`${p.NM_PRODUTO}${p.DS_TAMANHO ? ` - ${p.DS_TAMANHO}` : ""}`);
    setCodigo(p.DS_CODIGO);
    setTotal(String(Math.round(p.VL_UNITARIO * Number(qtd || 1) * 100) / 100));
    setBusca("");
    setAchadas([]);
  };

  const mudarQtd = (valor: string) => {
    setQtd(valor);
    if (peca && Number(valor) > 0) {
      setTotal(String(Math.round(peca.VL_UNITARIO * Number(valor) * 100) / 100));
    }
  };

  const salvar = async () => {
    const valor = Number(String(total).replace(",", "."));
    if (!produto.trim()) return toast.error("Informe o produto.");
    if (!Number.isFinite(valor) || total.trim() === "") {
      return toast.error("Informe o valor total.");
    }
    setSalvando(true);
    try {
      if (editando) {
        await api.put(`admin/vendas-presenciais/${venda!.CD_VENDA}`, {
          ...(data ? { DT_VENDA: data } : {}),
          NM_CLIENTE: cliente,
          NM_PRODUTO: produto,
          DS_CODIGO: codigo,
          VL_TOTAL: valor,
          NR_PARCELAS: Number(parcelas) || 1,
          ...(pagamento ? { TP_PAGAMENTO: pagamento } : {}),
          TP_SITUACAO: situacao,
          DS_OBSERVACAO: obs,
        });
      } else {
        await api.post("admin/vendas-presenciais", {
          ...(data ? { DT_VENDA: data } : {}),
          ...(cliente ? { NM_CLIENTE: cliente } : {}),
          NM_PRODUTO: produto,
          ...(codigo ? { DS_CODIGO: codigo } : {}),
          QT_ITEM: Number(qtd) || 1,
          ...(peca
            ? {
                CD_VARIACAO: peca.CD_VARIACAO,
                BL_BAIXAR_ESTOQUE: baixar ? "S" : "N",
                VL_UNITARIO: peca.VL_UNITARIO,
              }
            : {}),
          VL_TOTAL: valor,
          NR_PARCELAS: Number(parcelas) || 1,
          ...(pagamento ? { TP_PAGAMENTO: pagamento } : {}),
          TP_SITUACAO: situacao,
          ...(obs ? { DS_OBSERVACAO: obs } : {}),
        });
      }
      toast.success(editando ? "Venda atualizada." : "Venda registrada.");
      onSalvo();
      onClose();
    } catch (e: any) {
      const msg = e?.response?.data?.message;
      toast.error(Array.isArray(msg) ? msg.join(" ") : msg || "Erro ao salvar a venda.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen={aberto} onClose={onClose} panelClassName="max-w-2xl max-h-[92vh]">
      <div className="px-6 py-5 border-b border-gray-100 dark:border-white/5">
        <h3 className="text-lg font-black text-slate-900 dark:text-white">
          {editando ? `Venda #${venda!.CD_VENDA}` : "Nova venda presencial"}
        </h3>
      </div>

      <div className="p-6 overflow-y-auto space-y-4">
        {!editando && (
          <div className="space-y-1.5 relative">
            <label className={ROTULO} htmlFor="busca-peca">
              Peça do catálogo (opcional, baixa o estoque)
            </label>
            <input
              id="busca-peca"
              className={CAMPO}
              value={busca}
              onChange={(e) => buscarPeca(e.target.value)}
              placeholder="Digite o nome ou o código da peça"
            />
            {achadas.length > 0 && (
              <ul className="absolute z-10 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#102220] shadow-xl">
                {achadas.map((p) => (
                  <li key={p.CD_VARIACAO}>
                    <button
                      type="button"
                      onClick={() => escolherPeca(p)}
                      className="w-full text-left px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-white/5"
                    >
                      <span className="font-bold">{p.NM_PRODUTO}</span>
                      {p.DS_TAMANHO && ` - ${p.DS_TAMANHO}`}
                      <span className="block text-xs text-slate-500">
                        {p.DS_CODIGO} · {dinheiro(p.VL_UNITARIO)} · estoque {p.QT_ESTOQUE}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {peca && (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={baixar}
                  onChange={(e) => setBaixar(e.target.checked)}
                />
                Tirar {qtd || 1} do estoque ({peca.QT_ESTOQUE} disponíveis)
              </label>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5 sm:col-span-2">
            <label className={ROTULO} htmlFor="venda-produto">Produto *</label>
            <input id="venda-produto" className={CAMPO} value={produto} onChange={(e) => setProduto(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className={ROTULO} htmlFor="venda-cliente">Cliente</label>
            <input id="venda-cliente" className={CAMPO} value={cliente} onChange={(e) => setCliente(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className={ROTULO} htmlFor="venda-data">Data</label>
            <input id="venda-data" type="date" className={CAMPO} value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className={ROTULO} htmlFor="venda-codigo">Código</label>
            <input id="venda-codigo" className={CAMPO} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </div>
          {!editando && (
            <div className="space-y-1.5">
              <label className={ROTULO} htmlFor="venda-qtd">Quantidade</label>
              <input id="venda-qtd" type="number" min={1} className={CAMPO} value={qtd} onChange={(e) => mudarQtd(e.target.value)} />
            </div>
          )}
          <div className="space-y-1.5">
            <label className={ROTULO} htmlFor="venda-total">Valor total (R$) *</label>
            <input id="venda-total" inputMode="decimal" className={CAMPO} value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0,00" />
          </div>
          <div className="space-y-1.5">
            <label className={ROTULO} htmlFor="venda-parcelas">Parcelas</label>
            <input id="venda-parcelas" type="number" min={1} max={48} className={CAMPO} value={parcelas} onChange={(e) => setParcelas(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className={ROTULO} htmlFor="venda-pagamento">Forma de pagamento</label>
            <select id="venda-pagamento" className={CAMPO} value={pagamento} onChange={(e) => setPagamento(e.target.value)}>
              <option value="">Não informar</option>
              {Object.entries(PAGAMENTOS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className={ROTULO} htmlFor="venda-situacao">Situação</label>
            <select id="venda-situacao" className={CAMPO} value={situacao} onChange={(e) => setSituacao(e.target.value)}>
              <option value="RECEBIDO">Recebido</option>
              <option value="PENDENTE">Pendente (a receber)</option>
              {editando && <option value="TROCA">Troca</option>}
              {editando && <option value="CANCELADA">Cancelada (devolve ao estoque)</option>}
            </select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label className={ROTULO} htmlFor="venda-obs">Observações</label>
            <textarea id="venda-obs" rows={2} className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-black/20 p-3 text-sm outline-none" value={obs} onChange={(e) => setObs(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-100 dark:border-white/5">
        <button onClick={onClose} disabled={salvando} className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-sm font-bold">
          Cancelar
        </button>
        <button onClick={salvar} disabled={salvando} className="px-5 py-2.5 rounded-xl bg-[#11d4c4] text-[#0f1715] text-sm font-black disabled:opacity-50">
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </Modal>
  );
}
