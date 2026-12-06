export function CampoPersonalizavel({
  marcado,
  aoMudar,
}: {
  marcado: boolean;
  aoMudar: (valor: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 rounded-xl border border-gray-200 dark:border-white/10 p-4 cursor-pointer">
      <input
        type="checkbox"
        checked={marcado}
        onChange={(e) => aoMudar(e.target.checked)}
        className="mt-0.5 size-4 shrink-0"
      />
      <span className="text-sm text-gray-900 dark:text-white">
        <strong>Colar personalizável</strong>
        <span className="block text-xs text-slate-500">
          A loja pede Foto + Frase (pelo site ou WhatsApp) e a corrente:
          Feminina 45 cm ou Masculina 60 cm. O preço é o do produto.
        </span>
      </span>
    </label>
  );
}
