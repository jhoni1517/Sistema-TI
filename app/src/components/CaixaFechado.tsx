import React, { useEffect, useRef, useState } from "react";
import { Modal, Field, InputNumero } from "./ui";
import { aviso } from "./Aviso";
import { useApp } from "../store/AppStore";
import { precisaDeCaixaAberto, sessaoAberta } from "../lib/caixa";
import type { TipoMovimento } from "../lib/types";

/**
 * O caixa está fechado e tem dinheiro entrando.
 *
 * O lançamento entrava sem sessão e ficava fora de todo fechamento. Recusar
 * resolveria a conta e criaria outro problema: com o cliente na frente,
 * mandar a pessoa para outra tela abrir o caixa é perder o que ela digitou.
 * Então a pergunta aparece aqui mesmo, e o recebimento continua de onde
 * parou.
 */
type Resposta = { ok: true; sessaoId?: string } | { ok: false };

let perguntar: (() => Promise<Resposta>) | null = null;
let agora: () => { sessaoId?: string; naoCarregou: boolean } = () => ({ naoCarregou: false });

/**
 * Em qual caixa entra este dinheiro? Chame ANTES de gravar.
 * `ok: false` = a pessoa desistiu, ou não dá para saber: não grave nada.
 */
export async function caixaPara(tipo: TipoMovimento, forma?: string): Promise<Resposta> {
  const { sessaoId, naoCarregou } = agora();
  if (sessaoId) return { ok: true, sessaoId };
  if (!precisaDeCaixaAberto(tipo, forma)) return { ok: true };
  if (naoCarregou) {
    // Lista vazia por erro não é caixa fechado: abrir outro agora deixaria a
    // loja com dois caixas abertos e o dinheiro do dia repartido entre eles.
    aviso.erro(
      "Não deu para conferir se o caixa está aberto, porque essa lista não carregou.\n\n" +
        "Atualize a página e tente de novo. Nada foi lançado."
    );
    return { ok: false };
  }
  return perguntar ? perguntar() : { ok: true };
}

export const CaixaFechado: React.FC = () => {
  const { sessoes, fontesComFalha, abrirCaixa } = useApp();
  const [aberto, setAberto] = useState(false);
  const [troco, setTroco] = useState(0);
  const [gravando, setGravando] = useState(false);
  const responder = useRef<((r: Resposta) => void) | null>(null);

  agora = () => ({
    sessaoId: sessaoAberta(sessoes)?.id,
    naoCarregou: fontesComFalha.includes("sessoes"),
  });

  useEffect(() => {
    perguntar = () =>
      new Promise<Resposta>((resolve) => {
        responder.current?.({ ok: false });
        responder.current = resolve;
        setTroco(0);
        setAberto(true);
      });
    return () => {
      perguntar = null;
    };
  }, []);

  const encerrar = (r: Resposta) => {
    setAberto(false);
    responder.current?.(r);
    responder.current = null;
  };

  const abrir = async () => {
    if (gravando) return;
    setGravando(true);
    try {
      const s = await abrirCaixa(troco);
      encerrar({ ok: true, sessaoId: s.id });
    } catch (e) {
      aviso.erro("Não foi possível abrir o caixa:\n\n" + (e instanceof Error ? e.message : String(e)));
    } finally {
      setGravando(false);
    }
  };

  return (
    <Modal
      open={aberto}
      onClose={() => encerrar({ ok: false })}
      title="O caixa está fechado"
      maxWidth="max-w-md"
      footer={
        <>
          <button className="btn-secondary" onClick={() => encerrar({ ok: false })}>
            Cancelar
          </button>
          <button className="btn-success" disabled={gravando} onClick={abrir}>
            {gravando ? "Abrindo..." : "Abrir e continuar"}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-tinta-suave">
        Com o caixa fechado, este dinheiro ficaria fora de todo fechamento. Conte o troco da
        gaveta e continue de onde parou.
      </p>
      <Field label="Troco na gaveta agora (R$)">
        <InputNumero dinheiro autoFocus value={troco} onChange={(v) => setTroco(v ?? 0)} />
      </Field>
    </Modal>
  );
};
