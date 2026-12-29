// Tela do app: lê os campos, guarda no aparelho e desenha. As contas ficam em regras.js.
import {
  CATEGORIAS, arredondar, categoriaDe, dadosDeExemplo, dataISO, diaFechamento, fixoAtivo,
  faturaDe, formatarBRL, gerarBackup, indiceMes, juntarBackup, lerBackup, lerValor,
  numeroDaParcela, periodoDaFatura,
  resumoDaFatura, situacaoEmprestimo, somarMeses,
} from "./regras.js";

const CHAVE = "app-gastos-financeiros";
// O app abre zerado. Com ?exemplo no endereço, mostra dados fictícios para demonstração.
const MODO_EXEMPLO = new URLSearchParams(location.search).has("exemplo");
const $ = (id) => document.getElementById(id);

let estado = carregar();
let categoria = "mercado";
let modo = "gasto";
let editando = null;
let fatura = faturaDe(dataISO(), estado.cfg);

// ---------- Armazenamento (só neste aparelho) ----------
function carregar() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE));
    if (Array.isArray(salvo?.itens)) return { itens: salvo.itens, cfg: salvo.cfg ?? {} };
  } catch {
    // Armazenamento bloqueado ou dado corrompido: começa vazio.
  }
  return { itens: [], cfg: {} };
}

function guardar(novo) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(novo));
  } catch {
    $("msg").textContent = "Não salvou. O navegador bloqueou o armazenamento.";
    return false;
  }
  estado = novo;
  desenhar();
  return true;
}

const gravarItem = (item) =>
  guardar({ ...estado, itens: [...estado.itens.filter((i) => i.id !== item.id), item] });
const apagarItem = (id) =>
  guardar({ ...estado, itens: estado.itens.filter((i) => i.id !== id) });

// ---------- Ajudantes de tela ----------
function criar(tag, classe, ...filhos) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  el.append(...filhos);
  return el;
}

function botao(classe, texto, aoClicar) {
  const b = criar("button", classe, texto);
  b.type = "button";
  if (aoClicar) b.addEventListener("click", aoClicar);
  return b;
}

function botaoConfirmar(texto, acao) {
  const b = botao("del", texto, () => {
    if (b.classList.contains("armed")) return acao();
    b.classList.add("armed");
    b.textContent = "Confirmar?";
    setTimeout(() => {
      b.classList.remove("armed");
      b.textContent = texto;
    }, 3000);
  });
  return b;
}

const nomeDoMes = (mes) => {
  const [ano, m] = mes.split("-").map(Number);
  return new Date(ano, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
};

const vazio = (texto) => criar("div", "empty", texto);

function linha(item, detalhe, etiqueta, acoes) {
  const cat = categoriaDe(item.cat);
  const titulo = criar("b", "", item.desc || cat.nome);
  if (etiqueta) titulo.append(criar("span", "tag num", etiqueta));
  const el = criar(
    "div", "item",
    criar("i"),
    criar("div", "what", titulo, criar("small", "", detalhe)),
    criar("span", "val num", formatarBRL(item.valor)),
    acoes ?? criar("span"),
  );
  el.style.setProperty("--dot", `var(${cat.cor})`);
  return el;
}

// ---------- Desenho ----------
function desenhar() {
  const exemplo = MODO_EXEMPLO && estado.itens.length === 0;
  const itens = exemplo ? dadosDeExemplo(dataISO(), estado.cfg) : estado.itens;
  const resumo = resumoDaFatura(itens, fatura, estado.cfg);
  const periodo = periodoDaFatura(fatura, estado.cfg);

  $("sample").hidden = !exemplo;
  $("mes").textContent = `Fatura de ${nomeDoMes(fatura)}`;
  $("periodo").textContent =
    `Compras de ${periodo.inicio} a ${periodo.fim} · vence 01/${fatura.slice(5, 7)}`;
  $("fechDia").value = diaFechamento(estado.cfg, somarMeses(fatura, -1));
  $("total").textContent = formatarBRL(resumo.total);
  $("tFixos").textContent = formatarBRL(resumo.totalFixos);
  $("tDia").textContent = formatarBRL(resumo.totalDia);

  desenharCategorias(resumo.categorias);
  desenharFixos(resumo.fixos, exemplo);
  desenharGastos(resumo.gastos, exemplo);
  desenharEmprestimos(itens.filter((i) => i.tipo === "emprestimo"), exemplo);
}

function desenharCategorias(categorias) {
  $("bars").replaceChildren(...categorias.map(({ id, valor, percentual }) => {
    const cat = categoriaDe(id);
    const preenchido = criar("div", "fill");
    preenchido.style.width = `${percentual.toFixed(1)}%`;
    const barra = criar(
      "div", "bar",
      criar("span", "", cat.nome),
      criar("span", "num", formatarBRL(valor), criar("span", "pct", `${Math.round(percentual)}%`)),
      criar("div", "track", preenchido),
    );
    barra.style.setProperty("--dot", `var(${cat.cor})`);
    return barra;
  }));
}

function acoesDoItem(item, texto, acao) {
  return criar("div", "acts", botao("del", "Editar", () => editar(item)), botaoConfirmar(texto, acao));
}

function desenharFixos(fixos, exemplo) {
  const linhas = fixos.map((f) => {
    const nome = categoriaDe(f.cat).nome;
    const acoes = exemplo ? null : acoesDoItem(f, "Encerrar", () => encerrarFixo(f));
    if (!f.parcelas) return linha(f, `${nome} · todo mês`, "", acoes);
    const n = numeroDaParcela(f, fatura);
    const falta = f.parcelas - n;
    return linha(f, `${nome} · ${falta > 0 ? `faltam ${falta}` : "última parcela"}`, `${n}/${f.parcelas}`, acoes);
  });
  $("listFixos").replaceChildren(...(linhas.length ? linhas : [vazio("Nenhum gasto fixo nesta fatura.")]));
}

function desenharGastos(gastos, exemplo) {
  const nos = [];
  let dia = "";
  for (const g of gastos) {
    if (g.data !== dia) {
      dia = g.data;
      const [ano, m, d] = dia.split("-").map(Number);
      nos.push(criar("div", "day", new Date(ano, m - 1, d)
        .toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })));
    }
    nos.push(linha(g, categoriaDe(g.cat).nome, "",
      exemplo ? null : acoesDoItem(g, "Apagar", () => apagarItem(g.id))));
  }
  $("list").replaceChildren(...(nos.length ? nos : [vazio("Nenhum gasto nesta fatura ainda.")]));
}

function desenharEmprestimos(emprestimos, exemplo) {
  let falta = 0;
  const cartoes = emprestimos.map((e) => {
    const s = situacaoEmprestimo(e);
    falta += s.resta;
    const progresso = criar("div");
    progresso.style.width = `${(s.recebido / e.total) * 100}%`;
    const receber = botao("pay", s.quitado ? "Quitado ✓" : "Recebi uma parcela", () => receberParcela(e));
    receber.disabled = exemplo || s.quitado;
    const cartao = criar(
      "div", "loan",
      criar("div", "who", criar("b", "", e.pessoa), criar("small", "", e.desc)),
      criar("div", "left num", s.quitado
        ? `Recebido: ${formatarBRL(e.total)}`
        : `Falta receber ${formatarBRL(s.resta)} de ${formatarBRL(e.total)}`),
      criar("div", "prog", progresso),
      criar("div", "now", criar("span", "num",
        `${s.quantas} de ${e.parcelas} recebidas · ${formatarBRL(s.parcela)} cada`), receber),
    );
    if (!exemplo) cartao.append(criar("div", "foot", botaoConfirmar("Apagar", () => apagarItem(e.id))));
    return cartao;
  });
  $("loans").replaceChildren(...(cartoes.length
    ? cartoes : [criar("div", "list", vazio("Ninguém te deve por enquanto."))]));
  $("cDevem").textContent = falta > 0 ? formatarBRL(falta) : "";
}

// ---------- Ações ----------
function encerrarFixo(fixo) {
  // Some desta fatura em diante; as anteriores continuam contando.
  const fim = somarMeses(fatura, -1);
  return fixoAtivo(fixo, fim) ? gravarItem({ ...fixo, fim }) : apagarItem(fixo.id);
}

function receberParcela(emprestimo) {
  const recebidas = emprestimo.recebidas ?? [];
  gravarItem({ ...emprestimo, recebidas: [...recebidas, somarMeses(emprestimo.inicio, recebidas.length)] });
}

function pintarCategorias() {
  for (const b of $("chips").children) b.setAttribute("aria-pressed", b.dataset.id === categoria);
}

function trocarModo(novo) {
  modo = novo;
  $("tGasto").setAttribute("aria-pressed", novo === "gasto");
  $("tFixo").setAttribute("aria-pressed", novo === "fixo");
  $("rowDia").hidden = novo !== "gasto";
  $("rowFixo").hidden = novo !== "fixo";
  const textos = { gasto: "Anotar gasto", fixo: "Salvar gasto fixo" };
  $("salvar").textContent = editando ? "Salvar alteração" : textos[novo];
}

function limparFormulario() {
  editando = null;
  $("form").reset();
  $("data").value = dataISO();
  $("inicioF").value = faturaDe(dataISO(), estado.cfg);
  $("cancelEd").hidden = true;
  $("salvar").disabled = true;
  trocarModo(modo);
}

function editar(item) {
  editando = item;
  categoria = categoriaDe(item.cat).id;
  pintarCategorias();
  trocarModo(item.tipo);
  $("valor").value = item.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
  if (item.tipo === "fixo") {
    $("descF").value = item.desc;
    $("inicioF").value = item.inicio;
    $("parcF").value = item.parcelas ?? "";
  } else {
    $("desc").value = item.desc;
    $("data").value = item.data;
  }
  $("salvar").disabled = false;
  $("cancelEd").hidden = false;
  $("form").scrollIntoView({ block: "start" });
}

function lerFormulario() {
  const base = {
    id: editando?.id ?? crypto.randomUUID?.() ?? `i${Date.now()}`,
    ts: editando?.ts ?? Date.now(),
    tipo: modo,
    cat: categoria,
    valor: arredondar(lerValor($("valor").value)),
  };
  if (modo === "gasto") {
    return { ...base, desc: $("desc").value.trim(), data: $("data").value || dataISO() };
  }
  const inicio = $("inicioF").value || faturaDe(dataISO(), estado.cfg);
  const parcelas = Math.floor(Number($("parcF").value));
  const fixo = { ...base, desc: $("descF").value.trim(), inicio };
  if (parcelas >= 2) return { ...fixo, parcelas, fim: somarMeses(inicio, parcelas - 1) };
  const jaEncerrado = editando?.tipo === "fixo" && !editando.parcelas ? editando.fim : null;
  return { ...fixo, fim: jaEncerrado };
}

function mudarFatura(n) {
  fatura = somarMeses(fatura, n);
  desenhar();
}

// ---------- Ligação dos eventos ----------
for (const c of CATEGORIAS) {
  const b = botao("chip", "", () => {
    categoria = c.id;
    pintarCategorias();
  });
  b.dataset.id = c.id;
  b.style.setProperty("--dot", `var(${c.cor})`);
  b.append(criar("i"), c.nome);
  $("chips").append(b);
}

$("tGasto").addEventListener("click", () => trocarModo("gasto"));
$("tFixo").addEventListener("click", () => trocarModo("fixo"));
$("cancelEd").addEventListener("click", limparFormulario);
$("prev").addEventListener("click", () => mudarFatura(-1));
$("next").addEventListener("click", () => mudarFatura(1));
$("valor").addEventListener("input", () => {
  $("salvar").disabled = !(lerValor($("valor").value) > 0);
});

$("fechDia").addEventListener("change", () => {
  const dia = Math.floor(Number($("fechDia").value));
  if (!(dia >= 1 && dia <= 31)) return desenhar();
  const fechamento = { ...estado.cfg.fechamento, [somarMeses(fatura, -1)]: dia };
  return guardar({ ...estado, cfg: { ...estado.cfg, fechamento } });
});

$("form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const item = lerFormulario();
  if (!(item.valor > 0)) return;
  const anterior = fatura;
  if (item.tipo === "gasto") fatura = faturaDe(item.data, estado.cfg);
  else if (indiceMes(fatura) < indiceMes(item.inicio)) fatura = item.inicio;
  if (!gravarItem(item)) {
    fatura = anterior;
    return;
  }
  $("msg").textContent = `Salvo: ${formatarBRL(item.valor)} em ${categoriaDe(item.cat).nome}.`;
  limparFormulario();
});

$("formEmp").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const total = arredondar(lerValor($("eTotal").value));
  const pessoa = $("ePessoa").value.trim();
  const parcelas = Math.max(1, Math.floor(Number($("eParc").value) || 1));
  if (!pessoa || !(total > 0)) {
    $("msgEmp").textContent = "Preencha o nome e um valor maior que zero.";
    return;
  }
  const salvou = gravarItem({
    id: crypto.randomUUID?.() ?? `i${Date.now()}`, ts: Date.now(), tipo: "emprestimo", pessoa,
    desc: $("eDesc").value.trim(), total, parcelas,
    inicio: $("eInicio").value || dataISO().slice(0, 7), recebidas: [],
  });
  if (!salvou) return;
  $("formEmp").reset();
  $("eInicio").value = dataISO().slice(0, 7);
  $("msgEmp").textContent = `Anotado: ${pessoa} te deve ${formatarBRL(total)}.`;
});

$("exportar").addEventListener("click", async () => {
  const nome = `gastos-${dataISO()}.json`;
  const arquivo = new File([gerarBackup(estado)], nome, { type: "application/json" });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
    } catch {
      // A pessoa fechou a janela de compartilhar.
    }
    return;
  }
  const link = criar("a");
  link.href = URL.createObjectURL(arquivo);
  link.download = nome;
  link.click();
  URL.revokeObjectURL(link.href);
});

$("importar").addEventListener("change", async (ev) => {
  const [arquivo] = ev.target.files;
  if (!arquivo) return;
  try {
    const backup = lerBackup(await arquivo.text());
    if (guardar(juntarBackup(estado, backup))) {
      fatura = faturaDe(dataISO(), estado.cfg);
      desenhar();
      const aviso = backup.ignorados ? ` ${backup.ignorados} inválidos ficaram de fora.` : "";
      $("msgBackup").textContent = `${backup.itens.length} itens importados.${aviso}`;
    }
  } catch {
    $("msgBackup").textContent = "Não deu para importar. Escolha um backup deste app.";
  }
  ev.target.value = "";
});

$("eInicio").value = dataISO().slice(0, 7);
pintarCategorias();
limparFormulario();
desenhar();
