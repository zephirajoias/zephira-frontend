"use client";

import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import {
  escolhaCompleta,
  Personalizacao,
  Rascunho,
} from "@/components/Personalizacao";
import { useCart } from "@/context/CartContext";
import { useLoja } from "@/context/LojaContext";
import { descontoPromocao, parcelasSemJuros, precoComDescontoPix } from "@/lib/formato";
import { api, ApiError } from "@/lib/api";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

interface Variacao {
  CD_VARIACAO: number;
  CD_SKU: string;
  DS_TAMANHO: string;
  QT_ESTOQUE: number;
}

interface Imagem {
  CD_IMAGEM: number;
  DS_URL: string;
  SN_PRINCIPAL: string;
  // Presente = foto só dessa variação (ex: a cor escolhida tem foto
  // própria); ausente/null = foto geral do produto.
  CD_VARIACAO?: number | null;
}

export interface ProdutoDetalhe {
  CD_PRODUTO: number;
  NM_PRODUTO: string;
  DS_SLUG: string;
  DS_DESCRICAO: string | null;
  VL_PRECO: string;
  VL_PRECO_PROMOCIONAL: string | null;
  IMAGENS_PRODUTO: Imagem[];
  VARIACOES_PRODUTO: Variacao[];
  DS_METADADOS?: { personalizavel?: boolean } | null;
}

const primeiraDisponivel = (p: ProdutoDetalhe | null) =>
  p?.VARIACOES_PRODUTO.find((v) => v.QT_ESTOQUE > 0)?.CD_VARIACAO ?? null;

// `inicial` vem do servidor (page.tsx): a página abre com o produto pronto.
// Sem ele (API falhou no servidor), busca pelo navegador como antes.
export default function ProdutoDetalhePage({
  inicial,
}: {
  inicial: ProdutoDetalhe | null;
}) {
  const params = useParams();
  const slug = params.slug as string;
  const { addToCart } = useCart();
  const { config } = useLoja();

  const [produto, setProduto] = useState<ProdutoDetalhe | null>(inicial);
  const [carregando, setCarregando] = useState(!inicial);
  const [naoEncontrado, setNaoEncontrado] = useState(false);
  const [imagemAtiva, setImagemAtiva] = useState(0);
  const [variacaoSelecionada, setVariacaoSelecionada] = useState<number | null>(
    () => primeiraDisponivel(inicial),
  );
  const [adicionado, setAdicionado] = useState(false);
  const [rascunho, setRascunho] = useState<Rascunho>({});

  // Variação com foto própria (ex: cor) troca a galeria pra essas fotos;
  // sem foto própria, mantém as fotos gerais do produto. Volta pra primeira
  // foto sempre que o conjunto muda, senão o índice podia sobrar de uma
  // galeria maior pra uma menor.
  useEffect(() => {
    setImagemAtiva(0);
  }, [variacaoSelecionada]);

  useEffect(() => {
    if (inicial) return;
    let ativo = true;

    async function carregar() {
      setCarregando(true);
      setNaoEncontrado(false);
      try {
        const res = await api.get<ProdutoDetalhe>(`/products/${slug}`);
        if (!ativo) return;
        setProduto(res);
        setVariacaoSelecionada(primeiraDisponivel(res));
      } catch (err) {
        if (!ativo) return;
        if (err instanceof ApiError && err.status === 404) {
          setNaoEncontrado(true);
        }
      } finally {
        if (ativo) setCarregando(false);
      }
    }

    carregar();
    return () => {
      ativo = false;
    };
  }, [slug, inicial]);

  const formatMoney = (v: string | number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(Number(v));

  const handleAddToCart = () => {
    if (!produto || !variacaoSelecionada) return;

    const variacao = produto.VARIACOES_PRODUTO.find(
      (v) => v.CD_VARIACAO === variacaoSelecionada,
    );
    if (!variacao) return;

    const personalizavel = produto.DS_METADADOS?.personalizavel === true;
    const escolha = personalizavel ? escolhaCompleta(rascunho) : null;
    if (personalizavel && !escolha) return;

    const imagem = imagens[0]?.DS_URL ?? "/placeholder.png";
    const preco = Number(
      produto.VL_PRECO_PROMOCIONAL ?? produto.VL_PRECO,
    );

    addToCart({
      // Cada personalização é uma linha própria no carrinho.
      ...(escolha
        ? { personalizacao: escolha, chave: `${variacao.CD_VARIACAO}-${Date.now()}` }
        : {}),
      CD_VARIACAO: variacao.CD_VARIACAO,
      slug: produto.DS_SLUG,
      nome: produto.NM_PRODUTO,
      tamanho: variacao.DS_TAMANHO,
      preco,
      imagem,
      estoqueDisponivel: variacao.QT_ESTOQUE,
    });

    setAdicionado(true);
    setTimeout(() => setAdicionado(false), 2000);
  };

  if (carregando) {
    return (
      <div className="min-h-screen bg-white font-display flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center py-32 text-slate-400 font-bold">
          Carregando...
        </main>
        <Footer />
      </div>
    );
  }

  if (naoEncontrado || !produto) {
    return (
      <div className="min-h-screen bg-white font-display flex flex-col">
        <Header />
        <main className="flex-1 flex flex-col items-center justify-center py-32 gap-4">
          <p className="text-slate-500 font-bold">Produto não encontrado.</p>
          <Link
            href="/"
            className="bg-primary text-bg-dark px-10 py-3 rounded-full font-black uppercase tracking-widest text-xs"
          >
            Voltar para a loja
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  // Prioridade: fotos da variação escolhida > fotos gerais do produto >
  // placeholder. (A chamada acima, handleAddToCart, está antes desse cálculo
  // no arquivo por causa da ordem dos hooks — ver "imagens" ali embaixo.)
  const fotosDaVariacao = produto.IMAGENS_PRODUTO.filter(
    (img) => img.CD_VARIACAO === variacaoSelecionada,
  );
  const fotosGerais = produto.IMAGENS_PRODUTO.filter((img) => !img.CD_VARIACAO);
  const imagens = fotosDaVariacao.length
    ? fotosDaVariacao
    : fotosGerais.length
      ? fotosGerais
      : [{ CD_IMAGEM: 0, DS_URL: "/placeholder.png", SN_PRINCIPAL: "S" }];
  const variacaoAtual = produto.VARIACOES_PRODUTO.find(
    (v) => v.CD_VARIACAO === variacaoSelecionada,
  );
  const semEstoque = produto.VARIACOES_PRODUTO.every(
    (v) => v.QT_ESTOQUE <= 0,
  );

  const personalizavel = produto.DS_METADADOS?.personalizavel === true;
  const faltaPersonalizar = personalizavel && !escolhaCompleta(rascunho);

  return (
    <div className="min-h-screen bg-white font-display text-text-main flex flex-col">
      <Header />

      <main className="flex-1 max-w-[1200px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        <nav className="text-[10px] sm:text-xs uppercase tracking-widest text-text-muted mb-8">
          <Link href="/" className="hover:text-primary transition-colors">
            Home
          </Link>
          <span className="mx-2 text-slate-300">/</span>
          <span className="text-text-main font-bold">{produto.NM_PRODUTO}</span>
        </nav>

        <div className="flex flex-col lg:flex-row gap-10 lg:gap-16">
          {/* GALERIA */}
          <div className="w-full lg:w-1/2">
            <div className="relative aspect-square rounded-[2.5rem] overflow-hidden bg-slate-50 border border-slate-100 mb-4">
              {imagens[imagemAtiva]?.DS_URL && (
                <Image
                  src={imagens[imagemAtiva].DS_URL}
                  alt={produto.NM_PRODUTO}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  priority
                  className="object-cover"
                />
              )}
            </div>
            {imagens.length > 1 && (
              <div className="flex gap-3">
                {imagens.map((img, i) => (
                  <button
                    key={img.CD_IMAGEM}
                    onClick={() => setImagemAtiva(i)}
                    className={`relative w-16 h-16 rounded-2xl overflow-hidden border-2 transition-all ${i === imagemAtiva ? "border-primary" : "border-slate-100"}`}
                  >
                    <Image
                      src={img.DS_URL}
                      alt=""
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* INFORMAÇÕES */}
          <div className="w-full lg:w-1/2">
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-widest text-text-main mb-4">
              {produto.NM_PRODUTO}
            </h1>

            <div className="mb-8">
              {(() => {
                const desconto = descontoPromocao(
                  produto.VL_PRECO,
                  produto.VL_PRECO_PROMOCIONAL,
                );
                if (!desconto) return null;
                return (
                  <p className="text-sm font-medium text-slate-400 mb-1 flex items-center gap-2">
                    <span>
                      de <s>{formatMoney(produto.VL_PRECO)}</s> por
                    </span>
                    <span className="rounded-full bg-primary text-bg-dark text-xs font-black px-2.5 py-0.5">
                      -{desconto}%
                    </span>
                  </p>
                );
              })()}
              <p className="text-3xl font-black text-primary">
                {formatMoney(produto.VL_PRECO_PROMOCIONAL ?? produto.VL_PRECO)}
              </p>
              {(() => {
                const parcelas = parcelasSemJuros(
                  produto.VL_PRECO_PROMOCIONAL ?? produto.VL_PRECO,
                  config?.NR_PARCELAS_SEM_JUROS,
                );
                return (
                  parcelas && (
                    <p className="text-sm font-medium text-slate-500 mt-1">
                      ou {parcelas.vezes}x de {parcelas.valor} sem juros
                    </p>
                  )
                );
              })()}
              {(() => {
                const pix = precoComDescontoPix(
                  produto.VL_PRECO_PROMOCIONAL ?? produto.VL_PRECO,
                  config?.VL_DESCONTO_PIX_PERCENTUAL,
                );
                return (
                  pix && (
                    <p className="text-sm font-medium text-emerald-600 mt-0.5">
                      {pix.valor} no Pix ({pix.percentual}% de desconto)
                    </p>
                  )
                );
              })()}
            </div>

            {produto.DS_DESCRICAO && (
              <p className="text-sm text-slate-500 font-medium leading-relaxed mb-8">
                {produto.DS_DESCRICAO}
              </p>
            )}

            {/* Colar personalizável com uma variação só não precisa do "Tamanho". */}
            {produto.VARIACOES_PRODUTO.length > (personalizavel ? 1 : 0) && (
              <div className="mb-8">
                <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">
                  Tamanho
                </h3>
                <div className="flex flex-wrap gap-3">
                  {produto.VARIACOES_PRODUTO.map((v) => (
                    <button
                      key={v.CD_VARIACAO}
                      disabled={v.QT_ESTOQUE <= 0}
                      onClick={() => setVariacaoSelecionada(v.CD_VARIACAO)}
                      className={`px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider border-2 transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                        variacaoSelecionada === v.CD_VARIACAO
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-slate-100 text-slate-500 hover:border-slate-300"
                      }`}
                    >
                      {v.DS_TAMANHO}
                      {v.QT_ESTOQUE <= 0 && " (esgotado)"}
                    </button>
                  ))}
                </div>
                {variacaoAtual && variacaoAtual.QT_ESTOQUE <= 5 && (
                  <p className="text-[10px] font-black text-amber-500 uppercase tracking-wider mt-2">
                    Últimas {variacaoAtual.QT_ESTOQUE} unidades
                  </p>
                )}
              </div>
            )}

            {personalizavel && (
              <Personalizacao valor={rascunho} aoMudar={setRascunho} />
            )}

            <button
              onClick={handleAddToCart}
              disabled={!variacaoSelecionada || semEstoque || faltaPersonalizar}
              className="w-full bg-bg-dark text-primary py-4.5 rounded-2xl font-black uppercase tracking-[0.2em] text-xs shadow-xl hover:scale-[1.02] active:scale-95 transition-all h-14 disabled:opacity-40 disabled:pointer-events-none"
            >
              {semEstoque
                ? "Produto esgotado"
                : adicionado
                  ? "Adicionado ✓"
                  : faltaPersonalizar
                    ? "Preencha a personalização"
                    : "Adicionar ao Carrinho"}
            </button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
