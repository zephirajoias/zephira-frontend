export type TipoPersonalizacao = "COLAR" | "PULSEIRA";

export function CampoPersonalizavel({
  marcado,
  aoMudar,
  tipo,
  aoMudarTipo,
}: {
  marcado: boolean;
  aoMudar: (valor: boolean) => void;
  tipo: TipoPersonalizacao;
  aoMudarTipo: (valor: TipoPersonalizacao) => void;
}) {
  return (
    <div className="rounded-xl border border-gray-200 dark:border-white/10 p-4 space-y-3">
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={marcado}
          onChange={(e) => aoMudar(e.target.checked)}
          className="mt-0.5 size-4 shrink-0"
        />
        <span className="text-sm text-gray-900 dark:text-white">
          <strong>Produto personalizável</strong>
          <span className="block text-xs text-slate-500">
            A loja pede Foto + Frase (pelo site ou WhatsApp). O preço é o do
            produto.
          </span>
        </span>
      </label>

      {marcado && (
        <div className="space-y-1.5">
          <label
            htmlFor="tipo-personalizacao"
            className="text-[11px] font-black uppercase tracking-widest text-gray-400"
          >
            Tipo de produto
          </label>
          <select
            id="tipo-personalizacao"
            value={tipo}
            onChange={(e) => aoMudarTipo(e.target.value as TipoPersonalizacao)}
            className="w-full h-11 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-black/20 px-4 text-sm text-gray-900 dark:text-white outline-none"
          >
            <option value="COLAR">Colar: corrente Feminina 45 cm ou Masculina 60 cm</option>
            <option value="PULSEIRA">Pulseira: modelo Feminino ou Masculino</option>
          </select>
        </div>
      )}
    </div>
  );
}
