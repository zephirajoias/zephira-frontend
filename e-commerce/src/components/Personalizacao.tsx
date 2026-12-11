"use client";

import {
  CORRENTES,
  enviarFoto,
  Escolha,
  OPCOES_POR_TIPO,
  TAMANHO_MAXIMO_FRASE,
  TipoPersonalizacao,
} from "@/lib/personalizacao";
import { useState } from "react";

export type Rascunho = Partial<Escolha> & { nomeDaFoto?: string };

export const escolhaCompleta = (r: Rascunho): Escolha | null => {
  if (!r.CORRENTE || !r.ENVIO) return null;
  if (r.ENVIO === "WHATSAPP") return { CORRENTE: r.CORRENTE, ENVIO: r.ENVIO };
  const frase = r.FRASE?.trim();
  if (!frase || !r.FOTO) return null;
  return { CORRENTE: r.CORRENTE, ENVIO: r.ENVIO, FRASE: frase, FOTO: r.FOTO };
};

function Opcao({
  nome,
  marcada,
  aoMarcar,
  children,
}: {
  nome: string;
  marcada: boolean;
  aoMarcar: () => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer text-sm font-bold transition-all ${marcada ? "border-primary bg-primary/10" : "border-slate-100 hover:border-slate-300"}`}
    >
      <input
        type="radio"
        name={nome}
        checked={marcada}
        onChange={aoMarcar}
        className="accent-primary size-4 shrink-0"
      />
      {children}
    </label>
  );
}

const TITULO =
  "text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3";

export function Personalizacao({
  valor,
  aoMudar,
  tipo = "COLAR",
}: {
  tipo?: TipoPersonalizacao;
  valor: Rascunho;
  aoMudar: React.Dispatch<React.SetStateAction<Rascunho>>;
}) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const mudar = (parte: Rascunho) => aoMudar((atual) => ({ ...atual, ...parte }));

  const escolherFoto = async (arquivo?: File) => {
    if (!arquivo) return;
    setErro(null);
    setEnviando(true);
    mudar({ FOTO: undefined, nomeDaFoto: undefined });
    try {
      mudar({ FOTO: await enviarFoto(arquivo), nomeDaFoto: arquivo.name });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu pra enviar a foto.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="mb-8 space-y-6">
      <fieldset>
        <legend className={TITULO}>Personalização *</legend>
        <Opcao nome="personalizacao" marcada aoMarcar={() => {}}>
          Foto + Frase
        </Opcao>
        <div className="mt-3 space-y-2">
          <Opcao
            nome="envio"
            marcada={valor.ENVIO === "SITE"}
            aoMarcar={() => mudar({ ENVIO: "SITE" })}
          >
            Enviar a foto e a frase agora, pelo site
          </Opcao>
          <Opcao
            nome="envio"
            marcada={valor.ENVIO === "WHATSAPP"}
            aoMarcar={() => mudar({ ENVIO: "WHATSAPP" })}
          >
            Enviar depois da compra, pelo WhatsApp
          </Opcao>
        </div>
        {valor.ENVIO === "SITE" && (
          <div className="mt-3 space-y-3">
            <label className="block text-xs font-bold text-slate-500">
              Sua foto
              <input
                type="file"
                accept="image/*,.heic,.heif"
                onChange={(e) => escolherFoto(e.target.files?.[0])}
                className="mt-2 block w-full text-xs file:mr-3 file:rounded-full file:border-0 file:bg-bg-dark file:text-primary file:px-4 file:py-2 file:font-black"
              />
            </label>
            <p className="text-xs font-bold" aria-live="polite">
              {enviando && <span className="text-slate-400">Enviando foto...</span>}
              {!enviando && valor.FOTO && (
                <span className="text-emerald-600 break-all">
                  Foto recebida ✓ {valor.nomeDaFoto}
                </span>
              )}
              {erro && <span className="text-red-500">{erro}</span>}
            </p>
            <label className="block text-xs font-bold text-slate-500">
              Sua frase
              <textarea
                value={valor.FRASE ?? ""}
                maxLength={TAMANHO_MAXIMO_FRASE}
                onChange={(e) => mudar({ FRASE: e.target.value })}
                rows={2}
                className="mt-2 w-full rounded-xl border-2 border-slate-100 p-3 text-sm text-text-main focus:border-primary outline-none"
              />
            </label>
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className={TITULO}>
          {tipo === "PULSEIRA" ? "Modelo *" : "Corrente *"}
        </legend>
        <div className="space-y-2">
          {OPCOES_POR_TIPO[tipo].map((chave) => (
            <Opcao
              key={chave}
              nome="corrente"
              marcada={valor.CORRENTE === chave}
              aoMarcar={() => mudar({ CORRENTE: chave })}
            >
              {CORRENTES[chave]}
            </Opcao>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
