import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy } from "lucide-react";
import { brl } from "../lib/format";
import { codigoPix } from "../lib/pix-loja";
import { aviso } from "./Aviso";

/**
 * QR do Pix com o valor já preenchido, para o cliente apontar o celular.
 *
 * Não confirma sozinho, e diz isso: comprovante na tela do cliente se
 * falsifica em um minuto, e quem confere é a conta da loja.
 */
export const PixDaVenda: React.FC<{ chave?: string; valor: number; loja: string }> = ({ chave, valor, loja }) => {
  const codigo = codigoPix(chave, valor, loja);
  const [qr, setQr] = useState("");

  useEffect(() => {
    let vale = true;
    setQr("");
    if (codigo) {
      QRCode.toDataURL(codigo, { width: 440, margin: 2 })
        .then((u) => vale && setQr(u))
        .catch(() => vale && setQr(""));
    }
    // O valor mudou no meio: o QR antigo cobraria o total de antes.
    return () => {
      vale = false;
    };
  }, [codigo]);

  if (!codigo) return null;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(codigo);
      aviso.sucesso("Código Pix copiado.");
    } catch {
      aviso.alerta("O navegador não deixou copiar. Use o QR.");
    }
  };

  return (
    <div className="mb-3 border border-linha p-3 text-center">
      {/* Fundo branco fixo: em modelo escuro o leitor do banco não lê o QR */}
      {qr && <img src={qr} alt={`QR do Pix de ${brl(valor)}`} width={200} height={200} className="mx-auto bg-white" />}
      <p className="mt-2 text-sm text-tinta">
        Pix de <b className="valor">{brl(valor)}</b>. Confira no aplicativo do banco se caiu antes de fechar.
      </p>
      <button type="button" className="btn-secondary mt-2 w-full" onClick={() => void copiar()}>
        <Copy size={16} /> Copiar código
      </button>
    </div>
  );
};
