import React, { useMemo, useState } from "react";
import { aviso } from "../components/Aviso";
import { Plus, Search, Pencil, Trash2, Users, Phone, MessageCircle, Wrench, User, Building2, ShieldAlert, Cake, KeyRound, Send, Recycle } from "lucide-react";
import { useApp } from "../store/AppStore";
import { useLocation } from "react-router-dom";
import { ImportarPorFoto } from "../components/ImportarPorFoto";
import { Modal, Field, EmptyState, SectionTitle, InputNumero } from "../components/ui";
import { db, obterLoja } from "../lib/db";
import {
  linkDaArea,
  linkDeAcesso,
  linkDeCadastro,
  mensagemDeAcesso,
  mensagemDeCadastro,
  mensagemDeFormulario,
} from "../lib/area-cliente";
import { abrirWhatsapp, uid, nowISO, whatsappLink, formatDate, brl, txt, mascaraDocumento, soDigitos, documentoValido } from "../lib/format";
import { normalizar } from "../lib/busca";
import { avaliarCliente, classificacaoDe, travaFiado, devendo } from "../lib/clientes";
import { garantiasDoCliente } from "../lib/garantia";
import { temModulo, temRecurso, vocabulario } from "../lib/ramos";
import { pendentesPorCliente, tiposDeCasco } from "../lib/casco";
import { useCascos, CascosDoCliente } from "../components/Cascos";
import { aoApagarCliente, textoDaConfirmacao } from "../lib/exclusao";
import { Relacionamento } from "../components/Relacionamento";
import { CLASSIFICACAO_META, type Classificacao, type Cliente } from "../lib/types";

const vazio = (): Cliente => ({
  id: uid(),
  nome: "",
  telefone: "",
  cpf: "",
  tipoPessoa: "fisica",
  email: "",
  endereco: "",
  observacoes: "",
  criadoEm: nowISO(),
});

export const Clientes: React.FC = () => {
  const { clientes, ordens, fiados, vendas, produtos, saveCliente, removeCliente, ramo, config } = useApp();
  const usaCasco = temRecurso(ramo, "casco");
  const cascos = useCascos(usaCasco);
  const pendentes = useMemo(() => pendentesPorCliente(cascos.lista || []), [cascos.lista]);
  const [cascosDe, setCascosDe] = useState<Cliente | null>(null);

  const mandarAcesso = async (c: Cliente) => {
    try {
      const token = await db.loja.gerarAcessoCliente(c.id);
      const link = linkDeAcesso(`${window.location.origin}${window.location.pathname}`, obterLoja(), token);
      if (!link) throw new Error("Entre de novo no sistema para gerar o link.");
      abrirWhatsapp(txt(c.telefone), mensagemDeAcesso(c.nome, config.nomeLoja, link));
    } catch (e) {
      aviso.erro("Não deu para gerar o acesso:\n\n" + (e instanceof Error ? e.message : String(e)));
    }
  };
  const temOS = temModulo(ramo, "os");

  /**
   * Link para o próprio cliente se cadastrar. Dois jeitos: só o formulário
   * (cai na lista, sem senha) ou o cadastro da área do cliente (com senha,
   * para acompanhar os consertos). Sem número, o WhatsApp abre a lista de
   * contatos com o texto pronto: é só escolher a pessoa.
   */
  const [linkPara, setLinkPara] = useState<{ telefone: string } | null>(null);
  const mandarCadastro = (telefone: string) => setLinkPara({ telefone: txt(telefone) });
  const enviarLink = async (tipo: "formulario" | "area") => {
    const telefone = linkPara?.telefone || "";
    try {
      if (!(await db.loja.areaClienteAtiva())) {
        return aviso.alerta(
          "A Área do cliente está desligada. Ligue em Configurações > Área do cliente e tente de novo."
        );
      }
      const origem = `${window.location.origin}${window.location.pathname}`;
      const link = tipo === "formulario" ? linkDeCadastro(origem, obterLoja()) : linkDaArea(origem, obterLoja());
      if (!link) throw new Error("Entre de novo no sistema para gerar o link.");
      abrirWhatsapp(
        telefone,
        tipo === "formulario"
          ? mensagemDeFormulario(config.nomeLoja, link)
          : mensagemDeCadastro(config.nomeLoja, link)
      );
      setLinkPara(null);
    } catch (e) {
      aviso.erro("Não deu para mandar o link:\n\n" + (e instanceof Error ? e.message : String(e)));
    }
  };
  const voc = vocabulario(ramo);

  /**
   * O que este cliente já significou para a loja.
   *
   * Sem isso, decidir se vale abrir exceção para ele é palpite: quem atende
   * lembra da última discussão, não dos dois anos de compra antes dela.
   */
  const historicoDoCliente = (id: string) => {
    const minhas = vendas.filter((v) => v.clienteId === id);
    const gasto = minhas.reduce(
      (s, v) =>
        s +
        Math.max(
          0,
          (v.itens || []).reduce(
            (t, i) => t + (Number(i.quantidade) || 0) * (Number(i.precoUnit) || 0),
            0
          ) - (Number(v.desconto) || 0)
        ),
      0
    );
    const minhasOS = ordens.filter((o) => o.clienteId === id);
    const datas = [
      ...minhas.map((v) => v.criadoEm),
      ...minhasOS.map((o) => o.entregueEm || o.criadoEm),
    ]
      .filter(Boolean)
      .sort();
    return {
      gasto,
      compras: minhas.length,
      ordens: minhasOS.length,
      devendo: devendo(id, fiados),
      garantias: garantiasDoCliente(ordens, id),
      ultima: datas[datas.length - 1] || "",
    };
  };
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<Cliente | null>(null);
  // O aviso do Painel abre esta lista direto (?chamar=1).
  const local = useLocation();
  const [relacionamento, setRelacionamento] = useState(() => new URLSearchParams(local.search).has("chamar"));
  const [filtroClasse, setFiltroClasse] = useState<Classificacao | "todos">("todos");

  const juridica = editando?.tipoPessoa === "juridica";

  const lista = useMemo(() => {
    const b = normalizar(busca);
    return [...clientes]
      .filter(
        (c) =>
          // Sem acento: nome de gente é cheio deles — José, Conceição,
          // Antônio, Inês. Quem digita "jose" tem que achar "José".
          normalizar(c.nome).includes(b) ||
          normalizar(c.nomeFantasia).includes(b) ||
          txt(c.telefone).includes(b) ||
          // compara só os dígitos: quem busca "52679" acha "52.679.376/0001-78"
          (soDigitos(b) !== "" && soDigitos(c.cpf).includes(soDigitos(b)))
      )
      .filter((c) => filtroClasse === "todos" || classificacaoDe(c) === filtroClasse)
      .sort((a, b) => txt(a.nome).localeCompare(txt(b.nome)));
  }, [clientes, busca, filtroClasse]);

  const osCount = (id: string) => ordens.filter((o) => o.clienteId === id).length;

  // Fatos do histórico do cliente aberto, para o dono decidir com dado na mão
  // em vez de memória do atendente.
  const avaliacao = useMemo(
    () =>
      editando
        ? avaliarCliente(editando, ordens, fiados)
        : { sinais: [], pontos: 0, sugestao: "normal" as Classificacao, atual: "normal" as Classificacao, divergente: false },
    [editando, ordens, fiados]
  );

  const salvar = async () => {
    if (!editando) return;
    if (!editando.nome.trim()) {
      return aviso.alerta(
        juridica ? "Informe a razão social." : "Informe o nome do cliente."
      );
    }
    if (!documentoValido(editando.cpf)) {
      return aviso.alerta(
        juridica
          ? "CNPJ inválido. Confira os números ou deixe o campo em branco."
          : "CPF inválido. Confira os números ou deixe o campo em branco."
      );
    }
    // Classificação sem motivo vira boato dentro do sistema: daqui a seis
    // meses ninguém sabe por que o cliente está marcado.
    if (
      classificacaoDe(editando) !== "normal" &&
      !txt(editando.motivoClassificacao).trim()
    ) {
      return aviso.alerta("Escreva o motivo da classificação. Sem isso, ninguém depois entende a marcação.");
    }
    try {
      await saveCliente({
        ...editando,
        classificadoEm:
          classificacaoDe(editando) !== "normal" ? editando.classificadoEm || nowISO() : undefined,
      });
      setEditando(null);
    } catch (e) {
      aviso.erro(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div>
      <SectionTitle
        title="Clientes"
        subtitle={`${clientes.length} cadastrado(s)`}
        action={
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary" onClick={() => setRelacionamento(true)}>
              <Cake size={18} /> Quem chamar hoje
            </button>
            {temOS && (
              <button className="btn-secondary" onClick={() => mandarCadastro("")}>
                <Send size={18} /> Mandar link de cadastro
              </button>
            )}
            <ImportarPorFoto oque="clientes" />
            <button className="btn-primary" onClick={() => setEditando(vazio())}>
              <Plus size={18} /> Novo cliente
            </button>
          </div>
        }
      />

      {relacionamento && <Relacionamento onClose={() => setRelacionamento(false)} />}

      {usaCasco && cascos.erro && (
        <p className="card mb-3 text-sm text-status-cancelada">Os cascos não carregaram: {cascos.erro}</p>
      )}
      {usaCasco && (
        <CascosDoCliente
          cliente={cascosDe}
          lista={cascos.lista || []}
          tipos={tiposDeCasco(produtos)}
          salvar={cascos.salvar}
          onClose={() => setCascosDe(null)}
        />
      )}

      <Modal open={!!linkPara} onClose={() => setLinkPara(null)} title="Mandar link de cadastro">
        <div className="space-y-2">
          <p className="text-sm text-slate-500">
            {linkPara?.telefone ? "Vai para o WhatsApp digitado." : "O WhatsApp abre para você escolher o contato."}
          </p>
          <button type="button" className="btn-secondary w-full !justify-start !py-3 text-left" onClick={() => enviarLink("formulario")}>
            <span>
              <b className="block">Só o cadastro</b>
              <span className="text-xs font-normal text-slate-500">
                O cliente preenche e aparece aqui na lista de clientes. Sem senha.
              </span>
            </span>
          </button>
          <button type="button" className="btn-secondary w-full !justify-start !py-3 text-left" onClick={() => enviarLink("area")}>
            <span>
              <b className="block">Cadastro + Área do cliente</b>
              <span className="text-xs font-normal text-slate-500">
                Ele cria uma senha e acompanha os consertos pelo celular.
              </span>
            </span>
          </button>
        </div>
      </Modal>

      <div className="mb-4 flex flex-wrap gap-2">
        {(["todos", "normal", "atencao", "bloqueado"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFiltroClasse(f)}
            className={`chip text-xs ${
              filtroClasse === f
                ? "bg-brand-600 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {f !== "todos" && (
              <span className={`h-2 w-2 rounded-full ${CLASSIFICACAO_META[f].corPonto}`} />
            )}
            {f === "todos" ? "Todos" : CLASSIFICACAO_META[f].label}
            {f !== "todos" && (
              <span className="opacity-60">
                {clientes.filter((c) => classificacaoDe(c) === f).length}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="relative mb-4 max-w-md">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          className="input pl-10"
          placeholder="Buscar por nome, telefone, CPF ou CNPJ..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      {lista.length === 0 ? (
        <EmptyState
          icon={<Users size={48} />}
          title="Nenhum cliente encontrado"
          hint="Cadastre seu primeiro cliente para começar."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((c) => (
            <div key={c.id} className="card">
              <div className="flex items-start justify-between">
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-800">
                    {c.nomeFantasia || c.nome}
                  </p>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {c.tipoPessoa === "juridica" && (
                      <span className="badge bg-slate-100 text-slate-600">
                        <Building2 size={11} /> Empresa
                      </span>
                    )}
                    {classificacaoDe(c) !== "normal" && (
                      <span
                        className={`badge ${CLASSIFICACAO_META[classificacaoDe(c)].cor}`}
                        title={txt(c.motivoClassificacao)}
                      >
                        <ShieldAlert size={11} /> {CLASSIFICACAO_META[classificacaoDe(c)].label}
                      </span>
                    )}
                  </div>
                  <p className="flex items-center gap-1 text-sm text-slate-500">
                    <Phone size={13} /> {c.telefone || "sem telefone"}
                  </p>
                </div>
                {/* Numa loja que não conserta nada, "0 OS" em toda linha da
                    lista é ruído puro: um número que nunca sai de zero e uma
                    chave inglesa que não quer dizer nada ali. */}
                {temOS && (
                  <span className="badge bg-brand-50 text-brand-700">
                    <Wrench size={12} /> {osCount(c.id)} {voc.ordemCurta}
                  </span>
                )}
              </div>
              {c.cpf && (
                <p className="mt-2 text-xs text-slate-400">
                  {soDigitos(c.cpf).length > 11 ? "CNPJ" : "CPF"}: {mascaraDocumento(c.cpf)}
                </p>
              )}
              <p className="mt-1 text-xs text-slate-400">Desde {formatDate(c.criadoEm)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {usaCasco && (
                  <button
                    className={`btn-secondary !px-2 !py-1 text-xs ${pendentes[c.id] ? "!border-sinal text-sinal" : ""}`}
                    onClick={() => setCascosDe(c)}
                  >
                    <Recycle size={14} /> {pendentes[c.id] ? `Deve ${pendentes[c.id]} casco${pendentes[c.id] === 1 ? "" : "s"}` : "Cascos"}
                  </button>
                )}
                {c.telefone && (
                  <a
                    href={whatsappLink(c.telefone, `Olá ${c.nome}, tudo bem?`)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary flex-1 !py-1.5 text-xs"
                  >
                    <MessageCircle size={14} /> WhatsApp
                  </a>
                )}
                {/* Link pessoal para o cliente criar a senha da área dele.
                    Sai pelo WhatsApp de sempre: nada de mensagem paga. */}
                {temOS && (
                  <button
                    className="btn-secondary !py-1.5 !px-2.5 text-xs"
                    title="Acesso: manda o link para o cliente criar a senha da área dele"
                    onClick={() => mandarAcesso(c)}
                  >
                    {/* No celular a lista é de uma coluna e cabe o texto. No
                        computador os cards ficam estreitos e o texto
                        empurrava a lixeira para fora: lá fica só o ícone. */}
                    <KeyRound size={14} /> <span className="sm:hidden">Acesso</span>
                  </button>
                )}
                <button
                  className="btn-secondary !py-1.5 !px-2.5"
                  onClick={() => setEditando(c)}
                >
                  <Pencil size={14} />
                </button>
                <button
                  className="btn-secondary !py-1.5 !px-2.5 text-red-600"
                  onClick={async () => {
                    {
                        // "Excluir Fulano?" não é pergunta, é armadilha: quem
                        // responde sim não sabe que ele deve R$ 340 e tem um
                        // notebook na bancada.
                        const r = aoApagarCliente(c, { fiados, ordens, vendas });
                        if (!r.pode) {
                          return aviso.alerta(`${r.titulo}\n\n${r.saida}`);
                        }
                        if (!confirm(textoDaConfirmacao(r))) return;
                        try {
                          await removeCliente(c.id);
                        } catch (e) {
                          // Sem await e sem catch, a falha era uma promessa
                          // rejeitada que ninguém escutava: o cliente sumia
                          // da tela e voltava na carga seguinte.
                          aviso.erro(
                            "Não foi possível excluir o cliente:\n\n" +
                              (e instanceof Error ? e.message : String(e))
                          );
                        }
                      }
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={!!editando}
        onClose={() => setEditando(null)}
        title={editando && clientes.find((x) => x.id === editando.id) ? "Editar cliente" : "Novo cliente"}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setEditando(null)}>
              Cancelar
            </button>
            <button className="btn-primary" onClick={salvar}>
              Salvar
            </button>
          </>
        }
      >
        {editando && (
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Fila no balcão: em vez de digitar tudo, manda o link e o
                cliente preenche no celular dele. */}
            {temOS && !clientes.some((x) => x.id === editando.id) && (
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 p-3">
                <p className="text-sm text-slate-500">
                  Prefere que o cliente preencha? {editando.telefone ? "Vai para o número digitado." : "Digite o WhatsApp abaixo ou escolha o contato."}
                </p>
                <button type="button" className="btn-secondary !py-1.5 text-xs" onClick={() => mandarCadastro(editando.telefone)}>
                  <Send size={14} /> Mandar link de cadastro
                </button>
              </div>
            )}
            {/* Pessoa física ou jurídica: muda os rótulos e o documento */}
            <div className="sm:col-span-2">
              <label className="label">Tipo de cliente</label>
              <div className="grid max-w-sm grid-cols-2 gap-2">
                {([
                  { k: "fisica", nome: "Pessoa física", icon: <User size={16} /> },
                  { k: "juridica", nome: "Empresa (CNPJ)", icon: <Building2 size={16} /> },
                ] as const).map((t) => (
                  <button
                    key={t.k}
                    type="button"
                    onClick={() => setEditando({ ...editando, tipoPessoa: t.k })}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                      (editando.tipoPessoa || "fisica") === t.k
                        ? "border-brand-500 bg-brand-50 text-brand-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {t.icon} {t.nome}
                  </button>
                ))}
              </div>
            </div>

            <Field
              label={juridica ? "Razão social *" : "Nome completo *"}
              className="sm:col-span-2"
            >
              <input
                className="input"
                value={editando.nome}
                onChange={(e) => setEditando({ ...editando, nome: e.target.value })}
              />
            </Field>

            {juridica && (
              <Field label="Nome fantasia" className="sm:col-span-2">
                <input
                  className="input"
                  placeholder="Como a empresa é conhecida"
                  value={editando.nomeFantasia || ""}
                  onChange={(e) => setEditando({ ...editando, nomeFantasia: e.target.value })}
                />
              </Field>
            )}

            <Field label="Telefone / WhatsApp">
              <input
                className="input"
                placeholder="(00) 00000-0000"
                value={editando.telefone}
                onChange={(e) => setEditando({ ...editando, telefone: e.target.value })}
              />
            </Field>

            <Field label={juridica ? "CNPJ" : "CPF"}>
              <input
                className="input"
                inputMode="numeric"
                placeholder={juridica ? "00.000.000/0000-00" : "000.000.000-00"}
                value={mascaraDocumento(editando.cpf)}
                onChange={(e) =>
                  setEditando({ ...editando, cpf: soDigitos(e.target.value) })
                }
              />
              {!documentoValido(editando.cpf) && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  Documento incompleto ou inválido
                </p>
              )}
            </Field>

            {juridica && (
              <Field label="Inscrição estadual">
                <input
                  className="input"
                  placeholder="Isento, se for o caso"
                  value={editando.inscricaoEstadual || ""}
                  onChange={(e) =>
                    setEditando({ ...editando, inscricaoEstadual: e.target.value })
                  }
                />
              </Field>
            )}
            <Field label="E-mail">
              <input
                className="input"
                value={editando.email}
                onChange={(e) => setEditando({ ...editando, email: e.target.value })}
              />
            </Field>
            <Field label="Endereço">
              <input
                className="input"
                value={editando.endereco}
                onChange={(e) => setEditando({ ...editando, endereco: e.target.value })}
              />
            </Field>
            <Field label={juridica ? "Fundação da empresa" : "Aniversário"}>
              <input
                type="date"
                className="input"
                value={editando.nascimento || ""}
                onChange={(e) => setEditando({ ...editando, nascimento: e.target.value })}
              />
              <p className="mt-1 text-xs text-slate-400">
                Aparece sozinho na Agenda todo ano. Se não souber o ano, use 1900.
              </p>
            </Field>
            {/* Teto do fiado: decisão de dono, tomada uma vez com a cabeça
                fria, em vez de decisão do atendente no balcão com fila. */}
            <Field label="Limite de fiado (R$)">
              <InputNumero
                className="input"
                value={editando.limiteFiado}
                onChange={(v) => setEditando({ ...editando, limiteFiado: v })}
              />
              <p className="mt-1 text-xs text-slate-400">
                {(() => {
                  const t = travaFiado(editando, fiados);
                  if (!t.temLimite) return `Vazio = sem teto. Deve hoje: ${brl(t.devendo)}.`;
                  return `Deve hoje ${brl(t.devendo)} — ainda cabem ${brl(t.disponivel)}.`;
                })()}
              </p>
            </Field>
            {/* Histórico: quanto este cliente já deixou aqui, o que ele
                comprou e o que ainda está na garantia. Sem isso, decidir se
                vale abrir exceção para ele é palpite. */}
            {clientes.some((c) => c.id === editando.id) && (
              <div className="sm:col-span-2 rounded-xl bg-slate-50 p-3">
                <p className="mb-2 text-sm font-semibold text-slate-700">
                  Histórico deste cliente
                </p>
                {(() => {
                  const hist = historicoDoCliente(editando.id);
                  return (
                    <>
                      <div className="flex flex-wrap gap-4 text-sm">
                        <span>
                          Já gastou: <b>{brl(hist.gasto)}</b>
                        </span>
                        <span>
                          Compras: <b>{hist.compras}</b>
                        </span>
                        {temOS && (
                          <span>
                            {voc.ordemPlural}: <b>{hist.ordens}</b>
                          </span>
                        )}
                        {hist.devendo > 0 && (
                          <span className="text-red-600">
                            Deve: <b>{brl(hist.devendo)}</b>
                          </span>
                        )}
                      </div>
                      {temOS && hist.garantias.length > 0 && (
                        <p className="mt-2 text-xs text-emerald-700">
                          {hist.garantias.length} serviço(s) ainda na garantia — o mais
                          curto vence em {hist.garantias[0].garantia.diasRestantes} dia(s).
                        </p>
                      )}
                      {hist.ultima && (
                        <p className="mt-1 text-xs text-slate-500">
                          Última vez aqui: {formatDate(hist.ultima)}
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            <Field label="Observações" className="sm:col-span-2">
              <textarea
                className="input"
                rows={2}
                value={editando.observacoes}
                onChange={(e) => setEditando({ ...editando, observacoes: e.target.value })}
              />
            </Field>

            {/* Classificação de risco: decisão da loja, com os fatos do lado */}
            <div className="sm:col-span-2 rounded-xl border border-slate-200 p-3">
              <label className="label">Classificação do cliente</label>
              <p className="mb-2 text-xs text-slate-500">
                Fica só aqui dentro. Não aparece no recibo nem na página de acompanhamento.
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {(["normal", "atencao", "bloqueado"] as const).map((k) => {
                  const meta = CLASSIFICACAO_META[k];
                  const ativo = classificacaoDe(editando) === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setEditando({ ...editando, classificacao: k })}
                      className={`rounded-lg border px-3 py-2 text-left transition ${
                        ativo
                          ? "border-brand-500 bg-brand-50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                        <span className={`h-2.5 w-2.5 rounded-full ${meta.corPonto}`} />
                        {meta.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {meta.descricao}
                      </span>
                    </button>
                  );
                })}
              </div>

              {classificacaoDe(editando) !== "normal" && (
                <div className="mt-3">
                  <label className="label">Motivo *</label>
                  <textarea
                    className="input"
                    rows={2}
                    placeholder="Ex.: deixou o notebook 4 meses parado e sumiu com R$ 380 em aberto"
                    value={editando.motivoClassificacao || ""}
                    onChange={(e) =>
                      setEditando({ ...editando, motivoClassificacao: e.target.value })
                    }
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Quem atender daqui a seis meses vai ler isso e entender na hora.
                    {editando.classificadoEm &&
                      ` Marcado em ${formatDate(editando.classificadoEm)}.`}
                  </p>
                </div>
              )}

              {/* O que o histórico mostra */}
              {avaliacao.sinais.length > 0 && (
                <div className="mt-3 rounded-lg bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    O que o histórico mostra
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {avaliacao.sinais.map((s, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-sm text-slate-600">
                        <span
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                            s.peso > 0 ? "bg-red-400" : "bg-emerald-400"
                          }`}
                        />
                        {s.texto}
                      </li>
                    ))}
                  </ul>
                  {avaliacao.divergente && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5">
                      <span className="text-sm text-slate-600">
                        Pelos fatos, esse cliente estaria em{" "}
                        <strong>{CLASSIFICACAO_META[avaliacao.sugestao].label}</strong>.
                      </span>
                      <button
                        type="button"
                        className="btn-secondary !py-1 !px-2.5 text-xs"
                        onClick={() =>
                          setEditando({ ...editando, classificacao: avaliacao.sugestao })
                        }
                      >
                        Aplicar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
