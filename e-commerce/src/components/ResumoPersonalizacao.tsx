import { PersonalizacaoDoPedido } from "@/lib/personalizacao";

export function ResumoPersonalizacao({
  corrente,
  envio,
  frase,
}: {
  corrente: string;
  envio: PersonalizacaoDoPedido["ENVIO"];
  frase?: string;
}) {
  return (
    <p className="text-[11px] text-slate-500 font-medium mb-1 break-words">
      Foto + Frase · {corrente}
      <br />
      {envio === "SITE"
        ? `Frase: “${frase}” (foto enviada)`
        : "Foto e frase pelo WhatsApp"}
    </p>
  );
}
