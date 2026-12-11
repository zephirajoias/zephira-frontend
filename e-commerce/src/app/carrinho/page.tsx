"use client";

import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { useAuth } from "@/context/AuthContext";
import { chaveDoItem, useCart } from "@/context/CartContext";
import { ResumoPersonalizacao } from "@/components/ResumoPersonalizacao";
import { CORRENTES } from "@/lib/personalizacao";
import { useLoja } from "@/context/LojaContext";
import { api, ApiError } from "@/lib/api";
import { parcelasSemJuros } from "@/lib/formato";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface Endereco {
  CD_ENDERECO: number;
  NR_CEP: string;
  NM_LOGRADOURO: string;
  NR_NUMERO: string;
  NM_BAIRRO: string;
  NM_CIDADE: string;
  DS_UF: string;
  DS_DOCUMENTO?: string | null;
}

interface OpcaoFrete {
  idServico: number;
  transportadora: string;
  servico: string;
  preco: number;
  prazoDias: number;
}

export default function CarrinhoPage() {
  const { items, removeFromCart, updateQuantity, totalPrice, totalItems, clearCart } =
    useCart();
  const { user, loading: carregandoAuth } = useAuth();
  const { config } = useLoja();
  const router = useRouter();

  const [enderecos, setEnderecos] = useState<Endereco[]>([]);
  const [enderecoSelecionado, setEnderecoSelecionado] = useState<number | null>(
    null,
  );
  const [mostrarNovoEndereco, setMostrarNovoEndereco] = useState(false);
  const [novoEndereco, setNovoEndereco] = useState({
    NR_CEP: "",
    NM_LOGRADOURO: "",
    NR_NUMERO: "",
    NM_BAIRRO: "",
    NM_CIDADE: "",
    DS_UF: "",
    DS_DOCUMENTO: "",
  });

  const [opcoesFrete, setOpcoesFrete] = useState<OpcaoFrete[]>([]);
  const [freteSelecionado, setFreteSelecionado] = useState<number | null>(null);
  const [carregandoFrete, setCarregandoFrete] = useState(false);

  const [erro, setErro] = useState<string | null>(null);
  const [finalizando, setFinalizando] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);

  // Como o cliente vai pagar. Só existe escolha quando a loja define desconto
  // no Pix; o desconto de verdade é calculado no servidor.
  const [metodoEscolhido, setMetodoEscolhido] = useState<"PIX" | "CARTAO">(
    "PIX",
  );

  const [codigoCupom, setCodigoCupom] = useState("");
  const [cupomAplicado, setCupomAplicado] = useState<{
    codigo: string;
    desconto: number;
    freteGratis: boolean;
  } | null>(null);
  const [erroCupom, setErroCupom] = useState<string | null>(null);
  const [validandoCupom, setValidandoCupom] = useState(false);

  useEffect(() => {
    if (!user) return;

    api
      .get<Endereco[]>("/loja/enderecos")
      .then((lista) => {
        setEnderecos(lista);
        if (lista.length > 0) setEnderecoSelecionado(lista[0].CD_ENDERECO);
        else setMostrarNovoEndereco(true);
      })
      .catch(() => {});
  }, [user]);

  // Recalcula o frete sempre que o endereço ou o total do carrinho muda
  // (o total entra no cálculo por causa do frete grátis a partir de um
  // valor mínimo, configurável em Configurações Gerais).
  useEffect(() => {
    const endereco = enderecos.find(
      (e) => e.CD_ENDERECO === enderecoSelecionado,
    );
    if (!endereco) {
      setOpcoesFrete([]);
      setFreteSelecionado(null);
      return;
    }

    setCarregandoFrete(true);
    setFreteSelecionado(null);
    api
      .get<OpcaoFrete[]>(
        `/frete/calcular?cep=${endereco.NR_CEP}&subtotal=${totalPrice}`,
      )
      .then((opcoes) => {
        setOpcoesFrete(opcoes);
        if (opcoes.length > 0) setFreteSelecionado(opcoes[0].idServico);
      })
      .catch(() => setOpcoesFrete([]))
      .finally(() => setCarregandoFrete(false));
  }, [enderecoSelecionado, enderecos, totalPrice]);

  const formatMoney = (v: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(v);

  const valorFreteBase =
    opcoesFrete.find((o) => o.idServico === freteSelecionado)?.preco ?? 0;
  const valorFrete = cupomAplicado?.freteGratis ? 0 : valorFreteBase;
  const descontoCupom = cupomAplicado?.desconto ?? 0;
  // Desconto do Pix: sobre as peças depois do cupom, nunca sobre o frete.
  // Mesma conta do servidor (pedidos.service.ts), só pra mostrar o valor.
  const percentualPix = Math.min(
    Math.max(Number(config?.VL_DESCONTO_PIX_PERCENTUAL) || 0, 0),
    99,
  );
  const temOpcaoPix = percentualPix > 0;
  const metodo = temOpcaoPix ? metodoEscolhido : null;
  const descontoPix =
    metodo === "PIX"
      ? Math.round((totalPrice - descontoCupom) * percentualPix) / 100
      : 0;
  const totalComFrete = totalPrice - descontoCupom - descontoPix + valorFrete;
  const economiaPix =
    Math.round((totalPrice - descontoCupom) * percentualPix) / 100;
  const parcelasCartao = parcelasSemJuros(
    totalPrice - descontoCupom + valorFrete,
    config?.NR_PARCELAS_SEM_JUROS,
  );

  // Brinde (caixinha de joia) a partir de X — Configurações Gerais no admin.
  // Vazio/0 desliga o aviso (loja não promete brinde nenhum).
  const brindeMinimo = Number(config?.VL_BRINDE_MINIMO) || 0;
  const faltaParaBrinde = brindeMinimo - totalPrice;

  // Preenche logradouro/bairro/cidade/UF a partir do CEP (ViaCEP, sem
  // chave). Número e complemento continuam manuais — o ViaCEP não sabe
  // essa parte do endereço.
  const buscarEnderecoPorCep = async (cepDigitado: string) => {
    const cepLimpo = cepDigitado.replace(/\D/g, "");
    if (cepLimpo.length !== 8) return;

    setBuscandoCep(true);
    try {
      const resposta = await fetch(
        `https://viacep.com.br/ws/${cepLimpo}/json/`,
      );
      const dados = await resposta.json();

      if (dados.erro) {
        setErro("CEP não encontrado.");
        return;
      }

      setErro(null);
      setNovoEndereco((prev) => ({
        ...prev,
        NM_LOGRADOURO: dados.logradouro || prev.NM_LOGRADOURO,
        NM_BAIRRO: dados.bairro || prev.NM_BAIRRO,
        NM_CIDADE: dados.localidade || prev.NM_CIDADE,
        DS_UF: dados.uf || prev.DS_UF,
      }));
    } catch {
      // ViaCEP fora do ar ou sem internet: deixa o cliente preencher na
      // mão, não trava o formulário.
    } finally {
      setBuscandoCep(false);
    }
  };

  const salvarNovoEndereco = async () => {
    setErro(null);
    try {
      const endereco = await api.post<Endereco>(
        "/loja/enderecos",
        novoEndereco,
      );
      setEnderecos((prev) => [endereco, ...prev]);
      setEnderecoSelecionado(endereco.CD_ENDERECO);
      setMostrarNovoEndereco(false);
    } catch (err) {
      setErro(
        err instanceof ApiError
          ? err.body?.message || "Não foi possível salvar o endereço."
          : "Não foi possível salvar o endereço.",
      );
    }
  };

  const aplicarCupom = async () => {
    const codigo = codigoCupom.trim().toUpperCase();
    if (!codigo) return;

    setValidandoCupom(true);
    setErroCupom(null);
    try {
      const resultado = await api.post<{
        desconto: number;
        freteGratis: boolean;
      }>("/loja/cupons/validar", {
        DS_CODIGO: codigo,
        VL_SUBTOTAL: totalPrice,
      });
      setCupomAplicado({ codigo, ...resultado });
    } catch (err) {
      setCupomAplicado(null);
      setErroCupom(
        err instanceof ApiError
          ? err.body?.message || "Cupom inválido."
          : "Não foi possível validar o cupom.",
      );
    } finally {
      setValidandoCupom(false);
    }
  };

  const removerCupom = () => {
    setCupomAplicado(null);
    setCodigoCupom("");
    setErroCupom(null);
  };

  const finalizarCompra = async () => {
    if (!enderecoSelecionado) {
      setErro("Selecione ou cadastre um endereço de entrega.");
      return;
    }

    // freteSelecionado pode ser 0 (Retirada na loja) — não pode usar
    // "!freteSelecionado" aqui, 0 é falsy em JS e bloquearia a retirada.
    if (freteSelecionado === null) {
      setErro("Selecione uma opção de frete.");
      return;
    }

    setErro(null);
    setFinalizando(true);

    try {
      const pedido = await api.post<{
        CD_PEDIDO: number;
        checkoutUrl: string | null;
      }>("/loja/pedidos/checkout", {
        CD_ENDERECO: enderecoSelecionado,
        itens: items.map((i) => ({
          CD_VARIACAO: i.CD_VARIACAO,
          QT_ITEM: i.quantidade,
          PERSONALIZACAO: i.personalizacao,
        })),
        CD_SERVICO_FRETE: freteSelecionado,
        DS_CODIGO_PROMOCIONAL: cupomAplicado?.codigo,
        ...(metodo ? { TP_METODO_PAGAMENTO: metodo } : {}),
      });

      // O carrinho continua cheio enquanto o cliente está no Mercado Pago:
      // se ele desistir e voltar, não perde o que escolheu. Ele é esvaziado
      // em /minha-conta?pedido=..., pra onde o Mercado Pago devolve quem
      // concluiu o pagamento (aprovado ou aguardando).
      if (pedido.checkoutUrl) {
        window.location.href = pedido.checkoutUrl;
      } else {
        clearCart();
        router.push(`/minha-conta?pedido=${pedido.CD_PEDIDO}`);
      }
    } catch (err) {
      setErro(
        err instanceof ApiError
          ? err.body?.message || "Não foi possível finalizar o pedido."
          : "Não foi possível finalizar o pedido.",
      );
    } finally {
      setFinalizando(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg-light flex flex-col font-display">
      <Header />

      <main className="flex-1 max-w-[1200px] mx-auto w-full p-4 sm:p-8">
        <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-widest text-text-main mb-10 text-center lg:text-left">
          Meu Carrinho <span className="text-primary">({totalItems})</span>
        </h1>

        {items.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-20 bg-white rounded-3xl border border-slate-100 shadow-sm"
          >
            <span className="material-symbols-outlined text-6xl text-slate-200 mb-4">
              shopping_bag
            </span>
            <p className="text-slate-500 font-bold mb-6">
              Seu carrinho está vazio.
            </p>
            <Link
              href="/"
              className="bg-primary text-bg-dark px-10 py-3 rounded-full font-black uppercase tracking-widest text-xs transition-all hover:bg-opacity-80"
            >
              Continuar Comprando
            </Link>
          </motion.div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-10">
            {/* LISTA DE PRODUTOS */}
            <div className="flex-1 space-y-4">
              <AnimatePresence initial={false}>
                {items.map((item) => (
                <motion.div
                  key={chaveDoItem(item)}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="bg-white p-4 sm:p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center gap-4 sm:gap-6 overflow-hidden"
                >
                  <div className="w-20 h-20 sm:w-28 sm:h-28 relative rounded-2xl overflow-hidden bg-slate-50 shrink-0">
                    <img
                      src={item.imagem}
                      alt={item.nome}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-text-main uppercase tracking-wider truncate mb-1">
                      {item.nome}
                    </h3>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Tamanho: {item.tamanho}
                    </p>
                    {item.personalizacao && (
                      <ResumoPersonalizacao
                        corrente={CORRENTES[item.personalizacao.CORRENTE]}
                        envio={item.personalizacao.ENVIO}
                        frase={item.personalizacao.FRASE}
                      />
                    )}
                    <p className="text-primary font-black text-sm sm:text-base mb-3">
                      {formatMoney(item.preco)}
                    </p>

                    <div className="flex items-center gap-4">
                      <div className="flex items-center border border-slate-200 rounded-full px-2 py-1">
                        <button
                          onClick={() =>
                            updateQuantity(
                              chaveDoItem(item),
                              item.quantidade - 1,
                            )
                          }
                          className="p-1 hover:text-primary"
                        >
                          <span className="material-symbols-outlined text-sm">
                            remove
                          </span>
                        </button>
                        <span className="w-8 text-center text-xs font-black">
                          {item.quantidade}
                        </span>
                        <button
                          onClick={() =>
                            updateQuantity(
                              chaveDoItem(item),
                              item.quantidade + 1,
                            )
                          }
                          disabled={item.quantidade >= item.estoqueDisponivel}
                          className="p-1 hover:text-primary disabled:opacity-30"
                        >
                          <span className="material-symbols-outlined text-sm">
                            add
                          </span>
                        </button>
                      </div>
                      <button
                        onClick={() => removeFromCart(chaveDoItem(item))}
                        className="text-slate-300 hover:text-red-500 transition-colors"
                      >
                        <span className="material-symbols-outlined text-xl">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>
                </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {/* RESUMO DO PEDIDO */}
            <aside className="w-full lg:w-96 space-y-6">
              {brindeMinimo > 0 && (
                <div
                  className={`p-5 rounded-3xl border text-xs font-bold flex items-center gap-3 ${
                    faltaParaBrinde <= 0
                      ? "bg-primary/10 border-primary/30 text-text-main"
                      : "bg-white border-slate-100 shadow-sm text-slate-500"
                  }`}
                >
                  <span className="material-symbols-outlined text-2xl text-primary shrink-0">
                    redeem
                  </span>
                  {faltaParaBrinde <= 0 ? (
                    <span>
                      Parabéns! Seu pedido ganhou uma caixinha de joia de
                      brinde. 🎁
                    </span>
                  ) : (
                    <span>
                      Falta {formatMoney(faltaParaBrinde)} para ganhar uma
                      caixinha de joia de brinde.
                    </span>
                  )}
                </div>
              )}

              {!carregandoAuth && !user && (
                <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm text-center">
                  <p className="text-sm font-bold text-slate-500 mb-4">
                    Entre na sua conta para finalizar a compra.
                  </p>
                  <Link
                    href="/login"
                    className="bg-bg-dark text-primary px-8 py-3 rounded-full font-black uppercase tracking-widest text-xs inline-block"
                  >
                    Entrar / Cadastrar
                  </Link>
                </div>
              )}

              {user && (
                <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                  <h2 className="text-xs font-black uppercase tracking-widest mb-4">
                    Endereço de Entrega
                  </h2>

                  {enderecos.length > 0 && !mostrarNovoEndereco && (
                    <div className="space-y-2 mb-4">
                      {enderecos.map((e) => (
                        <label
                          key={e.CD_ENDERECO}
                          className={`flex items-start gap-3 p-3 rounded-2xl border-2 cursor-pointer text-xs font-medium ${
                            enderecoSelecionado === e.CD_ENDERECO
                              ? "border-primary bg-primary/5"
                              : "border-slate-100"
                          }`}
                        >
                          <input
                            type="radio"
                            className="mt-1 accent-primary"
                            checked={enderecoSelecionado === e.CD_ENDERECO}
                            onChange={() =>
                              setEnderecoSelecionado(e.CD_ENDERECO)
                            }
                          />
                          <span>
                            {e.NM_LOGRADOURO}, {e.NR_NUMERO} — {e.NM_BAIRRO},{" "}
                            {e.NM_CIDADE}/{e.DS_UF}
                          </span>
                        </label>
                      ))}
                      <button
                        onClick={() => setMostrarNovoEndereco(true)}
                        className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline"
                      >
                        + Usar outro endereço
                      </button>
                    </div>
                  )}

                  {mostrarNovoEndereco && (
                    <div className="space-y-2">
                      <div className="relative">
                        <input
                          placeholder="CEP"
                          value={novoEndereco.NR_CEP}
                          onChange={(e) => {
                            setNovoEndereco({
                              ...novoEndereco,
                              NR_CEP: e.target.value,
                            });
                            if (e.target.value.replace(/\D/g, "").length === 8) {
                              buscarEnderecoPorCep(e.target.value);
                            }
                          }}
                          onBlur={(e) => buscarEnderecoPorCep(e.target.value)}
                          className="w-full p-2.5 pr-20 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-primary"
                        />
                        {buscandoCep && (
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                            Buscando...
                          </span>
                        )}
                      </div>
                      <input
                        placeholder="Logradouro"
                        value={novoEndereco.NM_LOGRADOURO}
                        onChange={(e) =>
                          setNovoEndereco({
                            ...novoEndereco,
                            NM_LOGRADOURO: e.target.value,
                          })
                        }
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-primary"
                      />
                      <input
                        placeholder="Número"
                        value={novoEndereco.NR_NUMERO}
                        onChange={(e) =>
                          setNovoEndereco({
                            ...novoEndereco,
                            NR_NUMERO: e.target.value,
                          })
                        }
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-primary"
                      />
                      <input
                        placeholder="Bairro"
                        value={novoEndereco.NM_BAIRRO}
                        onChange={(e) =>
                          setNovoEndereco({
                            ...novoEndereco,
                            NM_BAIRRO: e.target.value,
                          })
                        }
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-primary"
                      />
                      <div className="flex gap-2">
                        <input
                          placeholder="Cidade"
                          value={novoEndereco.NM_CIDADE}
                          onChange={(e) =>
                            setNovoEndereco({
                              ...novoEndereco,
                              NM_CIDADE: e.target.value,
                            })
                          }
                          className="flex-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-primary"
                        />
                        <input
                          placeholder="UF"
                          maxLength={2}
                          value={novoEndereco.DS_UF}
                          onChange={(e) =>
                            setNovoEndereco({
                              ...novoEndereco,
                              DS_UF: e.target.value,
                            })
                          }
                          className="w-16 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-primary uppercase"
                        />
                      </div>
                      <input
                        placeholder="CPF (necessário para gerar a etiqueta de envio)"
                        value={novoEndereco.DS_DOCUMENTO}
                        onChange={(e) =>
                          setNovoEndereco({
                            ...novoEndereco,
                            DS_DOCUMENTO: e.target.value,
                          })
                        }
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-primary"
                      />
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={salvarNovoEndereco}
                          className="flex-1 bg-bg-dark text-primary py-2.5 rounded-xl font-black uppercase tracking-widest text-[10px]"
                        >
                          Salvar Endereço
                        </button>
                        {enderecos.length > 0 && (
                          <button
                            onClick={() => setMostrarNovoEndereco(false)}
                            className="px-4 text-[10px] font-black uppercase tracking-widest text-slate-400"
                          >
                            Cancelar
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {user && enderecoSelecionado && !mostrarNovoEndereco && (
                <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                  <h2 className="text-xs font-black uppercase tracking-widest mb-4">
                    Frete
                  </h2>

                  {carregandoFrete && (
                    <p className="text-xs text-slate-400 font-bold">
                      Calculando frete...
                    </p>
                  )}

                  {!carregandoFrete && opcoesFrete.length === 0 && (
                    <p className="text-xs text-slate-400 font-bold">
                      Não encontramos opções de frete para esse CEP.
                    </p>
                  )}

                  {!carregandoFrete && opcoesFrete.length > 0 && (
                    <div className="space-y-2">
                      {opcoesFrete.map((opcao) => (
                        <label
                          key={opcao.idServico}
                          className={`flex items-center justify-between gap-3 p-3 rounded-2xl border-2 cursor-pointer text-xs font-medium ${
                            freteSelecionado === opcao.idServico
                              ? "border-primary bg-primary/5"
                              : "border-slate-100"
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            <input
                              type="radio"
                              className="accent-primary"
                              checked={freteSelecionado === opcao.idServico}
                              onChange={() =>
                                setFreteSelecionado(opcao.idServico)
                              }
                            />
                            <span>
                              {opcao.idServico === 0 ? (
                                opcao.servico
                              ) : (
                                <>
                                  {/* PAC, SEDEX e Mini Envios são todos
                                      "Correios": o nome do serviço é o que
                                      diferencia as opções. */}
                                  {opcao.servico}
                                  {!opcao.servico
                                    .toLowerCase()
                                    .includes(
                                      opcao.transportadora.toLowerCase(),
                                    ) && ` · ${opcao.transportadora}`}{" "}
                                  — até {opcao.prazoDias}{" "}
                                  {opcao.prazoDias === 1
                                    ? "dia útil"
                                    : "dias úteis"}
                                </>
                              )}
                            </span>
                          </span>
                          <span className="font-black text-text-main">
                            {opcao.preco === 0
                              ? "Grátis"
                              : formatMoney(opcao.preco)}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="bg-bg-dark text-white p-8 rounded-[2.5rem] shadow-xl">
                <h2 className="text-lg font-black uppercase tracking-widest mb-6 border-b border-white/10 pb-4">
                  Resumo
                </h2>

                <div className="mb-6">
                  {cupomAplicado ? (
                    <div className="flex items-center justify-between gap-2 bg-primary/10 border border-primary/30 rounded-2xl px-4 py-3">
                      <span className="text-xs font-black text-primary uppercase tracking-wider">
                        Cupom {cupomAplicado.codigo} aplicado
                      </span>
                      <button
                        onClick={removerCupom}
                        className="text-[10px] font-bold text-white/50 hover:text-white uppercase tracking-widest"
                      >
                        Remover
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div className="flex gap-2">
                        <input
                          placeholder="Cupom de desconto"
                          value={codigoCupom}
                          onChange={(e) => setCodigoCupom(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && aplicarCupom()}
                          className="flex-1 min-w-0 p-3 bg-white/5 border border-white/15 rounded-xl text-xs font-bold outline-none focus:border-primary placeholder:text-white/40 uppercase"
                        />
                        <button
                          onClick={aplicarCupom}
                          disabled={validandoCupom || !codigoCupom.trim()}
                          className="shrink-0 px-5 bg-white/10 hover:bg-white/20 rounded-xl font-black uppercase tracking-widest text-[10px] disabled:opacity-40"
                        >
                          {validandoCupom ? "..." : "Aplicar"}
                        </button>
                      </div>
                      {erroCupom && (
                        <p className="text-[10px] font-bold text-red-300 mt-2">
                          {erroCupom}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {temOpcaoPix && (
                  <fieldset className="mb-6 space-y-2">
                    <legend className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-3">
                      Como você vai pagar?
                    </legend>
                    <label
                      className={`flex items-start gap-3 rounded-2xl border-2 p-3 cursor-pointer transition-all ${metodo === "PIX" ? "border-emerald-400 bg-emerald-400/10" : "border-white/10"}`}
                    >
                      <input
                        type="radio"
                        name="metodo-pagamento"
                        checked={metodo === "PIX"}
                        onChange={() => setMetodoEscolhido("PIX")}
                        className="mt-1 accent-emerald-400"
                      />
                      <span className="text-sm font-bold">
                        Pix
                        <span className="ml-2 rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-black text-bg-dark">
                          -{percentualPix}%
                        </span>
                        <span className="block text-xs font-medium opacity-70">
                          Você economiza {formatMoney(economiaPix)}. Pagamento
                          só por Pix.
                        </span>
                      </span>
                    </label>
                    <label
                      className={`flex items-start gap-3 rounded-2xl border-2 p-3 cursor-pointer transition-all ${metodo === "CARTAO" ? "border-primary bg-primary/10" : "border-white/10"}`}
                    >
                      <input
                        type="radio"
                        name="metodo-pagamento"
                        checked={metodo === "CARTAO"}
                        onChange={() => setMetodoEscolhido("CARTAO")}
                        className="mt-1 accent-primary"
                      />
                      <span className="text-sm font-bold">
                        Cartão de crédito ou débito
                        <span className="block text-xs font-medium opacity-70">
                          {parcelasCartao
                            ? `Até ${parcelasCartao.vezes}x de ${parcelasCartao.valor} sem juros`
                            : "Pagamento à vista"}
                        </span>
                      </span>
                    </label>
                  </fieldset>
                )}

                <div className="space-y-4 mb-8">
                  <div className="flex justify-between text-sm font-medium opacity-70">
                    <span>Subtotal</span>
                    <span>{formatMoney(totalPrice)}</span>
                  </div>
                  {cupomAplicado && descontoCupom > 0 && (
                    <div className="flex justify-between text-sm font-medium text-primary">
                      <span>Desconto do cupom</span>
                      <span>-{formatMoney(descontoCupom)}</span>
                    </div>
                  )}
                  {descontoPix > 0 && (
                    <div className="flex justify-between text-sm font-bold text-emerald-400">
                      <span>Desconto no Pix ({percentualPix}%)</span>
                      <span>-{formatMoney(descontoPix)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-medium opacity-70">
                    <span>Frete</span>
                    <span>
                      {freteSelecionado !== null
                        ? cupomAplicado?.freteGratis
                          ? "Grátis (cupom)"
                          : formatMoney(valorFrete)
                        : "Selecione o endereço"}
                    </span>
                  </div>
                  <div className="flex justify-between text-xl font-black pt-4 border-t border-white/10">
                    <span>Total</span>
                    <span className="text-primary">
                      {formatMoney(totalComFrete)}
                    </span>
                  </div>
                </div>

                {erro && (
                  <div className="bg-red-500/20 border border-red-400/30 text-red-200 text-xs font-bold rounded-2xl px-4 py-3 mb-4">
                    {erro}
                  </div>
                )}

                <button
                  onClick={finalizarCompra}
                  disabled={!user || finalizando}
                  className="w-full bg-primary text-bg-dark py-4 rounded-2xl font-black uppercase tracking-[0.2em] text-xs shadow-lg hover:scale-[1.02] transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
                >
                  {finalizando ? "Processando..." : "Finalizar Compra"}
                </button>

                <p className="text-[10px] text-center mt-6 opacity-40 uppercase font-bold tracking-widest flex items-center justify-center gap-2">
                  <span className="material-symbols-outlined text-xs">
                    lock
                  </span>{" "}
                  Ambiente Seguro
                </p>
              </div>
            </aside>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
