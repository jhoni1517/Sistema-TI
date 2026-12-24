import React, { useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { aviso } from "./Aviso";
import { Modal, Field, InputNumero } from "./ui";
import { useApp } from "../store/AppStore";
import { brl, nowISO, uid } from "../lib/format";
import { sessaoAberta } from "../lib/caixa";
import { grama } from "../lib/estoque";
import { MOTIVOS_DO_ACERTO, perdaDoAcerto } from "../lib/prateleira";
import type { Produto } from "../lib/types";

/**
 * Corrigir quantidade e preço sem abrir o cadastro inteiro.
 *
 * A correção mais comum do balcão ("aqui só tem 3") passava por um formulário
 * de vinte campos e uma janela do navegador pedindo o motivo digitado. Aqui
 * são dois números e um toque no motivo.
 */
export const AcertoRapido: React.FC<{ produto: Produto; onClose: () => void; onEntrada: () => void }> = ({
  produto,
  onClose,
  onEntrada,
}) => {
  const { sessoes, saveMovimento, saveProduto, moverEstoque, auditar } = useApp();
  const [contado, setContado] = useState<number | undefined>(produto.quantidade || 0);
  const [preco, setPreco] = useState<number | undefined>(produto.preco); // preco-cru-proposital: aqui se corrige o cadastro
  const [motivo, setMotivo] = useState("");
  const [gravando, setGravando] = useState(false);
  /** Um id por acerto: tentar de novo não lança a perda duas vezes */
  const idDaPerda = useRef(uid());
  const [perdaLancada, setPerdaLancada] = useState(false);
  const sessao = useMemo(() => sessaoAberta(sessoes), [sessoes]);

  const antes = Number(produto.quantidade) || 0;
  const diferenca = contado === undefined ? 0 : grama(contado - antes);
  const mudouPreco = preco !== undefined && preco !== produto.preco; // preco-cru-proposital
  const perda = contado === undefined ? 0 : perdaDoAcerto(produto, contado, motivo);
  const un = produto.porPeso ? " kg" : "";

  const salvar = async () => {
    if (gravando) return;
    if (contado === undefined && !produto.servico) return aviso.alerta("Diga quanto tem na prateleira. Se não tem nenhum, ponha 0.");
    if (preco === undefined) return aviso.alerta("Diga o preço de venda.");
    if (diferenca !== 0 && !motivo) return aviso.alerta("Toque no motivo da diferença. Ele fica registrado.");
    if (diferenca === 0 && !mudouPreco) return onClose();
    setGravando(true);
    let entrouPerda = perdaLancada;
    try {
      // Dinheiro primeiro: falhando no meio, sobra uma perda sem a baixa, que
      // a conferência mostra. Ao contrário, a mercadoria some calada.
      if (perda > 0) {
        await saveMovimento({
          id: idDaPerda.current,
          tipo: "saida",
          categoria: "Perda de estoque",
          descricao: `${produto.nome}: ${motivo}`,
          valor: perda,
          formaPagamento: "outro",
          compraEstoque: false,
          sessaoId: sessao?.id,
          data: nowISO(),
        });
        entrouPerda = true;
        setPerdaLancada(true);
      }
      const comPreco = { ...produto, preco };
      if (mudouPreco) await saveProduto(comPreco);
      if (diferenca !== 0) {
        // Soma no banco, e não regrava o saldo: outro caixa pode estar vendendo.
        await moverEstoque(comPreco, diferenca);
        await auditar("estoque", { alvo: produto.nome, antes, depois: grama(antes + diferenca), motivo });
      }
      aviso.sucesso(`${produto.nome}: acertado.`);
      onClose();
    } catch (e) {
      aviso.erro(
        "Não foi possível acertar o produto:\n\n" +
          (e instanceof Error ? e.message : String(e)) +
          (entrouPerda ? "\n\nA perda já foi lançada. Toque em Salvar de novo aqui mesmo: ela não entra duas vezes." : "")
      );
    } finally {
      setGravando(false);
    }
  };

  const mexer = (d: number) => setContado(Math.max(0, grama((contado || 0) + d)));

  return (
    <Modal
      open
      onClose={onClose}
      title={produto.nome}
      maxWidth="max-w-md"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" disabled={gravando} onClick={salvar}>{gravando ? "Salvando..." : "Salvar"}</button>
        </>
      }
    >
      <fieldset disabled={gravando || perdaLancada} className="space-y-4">
        {!produto.servico && (
          <Field label="Quanto tem na prateleira">
            <div className="flex items-center gap-2">
              <button type="button" className="btn-secondary shrink-0" aria-label="Tirar um" onClick={() => mexer(-1)}><Minus size={18} /></button>
              <InputNumero className="input valor text-center !text-2xl" min={0} value={contado} onChange={setContado} />
              <button type="button" className="btn-secondary shrink-0" aria-label="Pôr um" onClick={() => mexer(1)}><Plus size={18} /></button>
            </div>
            <p className="mt-1 text-sm text-tinta-suave">
              No sistema: <span className="valor">{antes}{un}</span>
              {diferenca !== 0 && <>. {(diferenca < 0 ? "Falta" : "Sobra") + (Math.abs(diferenca) > 1 ? "m" : "")} <span className="valor">{Math.abs(diferenca)}{un}</span></>}
            </p>
          </Field>
        )}

        {diferenca !== 0 && (
          <div>
            <p className="label">Por que mudou?</p>
            <div className="flex flex-wrap gap-2">
              {MOTIVOS_DO_ACERTO.filter((m) => diferenca < 0 || m.texto === "Contei a prateleira" || !m.perda).map((m) => (
                <button
                  key={m.texto}
                  type="button"
                  aria-pressed={motivo === m.texto}
                  className={motivo === m.texto ? "btn-primary" : "btn-secondary"}
                  onClick={() => setMotivo(m.texto)}
                >
                  {m.texto}
                </button>
              ))}
            </div>
            {perda > 0 && motivo && (
              <p className="mt-2 text-sm text-tinta">
                <span className="valor font-semibold">{brl(perda)}</span> entram como perda no resultado do mês. Não sai dinheiro da gaveta.
              </p>
            )}
            {diferenca > 0 && (
              <p className="mt-2 text-sm text-tinta-suave">
                Comprou mais?{" "}
                <button type="button" className="underline" onClick={onEntrada}>Lance pela Entrada</button>, que registra o custo e o pagamento.
              </p>
            )}
          </div>
        )}

        <Field label={produto.porPeso ? "Preço de venda do quilo" : "Preço de venda"}>
          <InputNumero dinheiro className="input valor" min={0} value={preco} onChange={setPreco} />
          {preco !== undefined && preco < (produto.custo || 0) && (
            <p className="mt-1 text-sm font-semibold text-tinta">Abaixo do custo, que é {brl(produto.custo)}.</p>
          )}
        </Field>
      </fieldset>
    </Modal>
  );
};
