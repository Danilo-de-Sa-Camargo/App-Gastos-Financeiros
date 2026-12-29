// Regras de negócio do app. Sem tela e sem armazenamento: só cálculo, para ser fácil de testar.

export const DIA_FECHAMENTO_PADRAO = 25;

export const CATEGORIAS = [
  { id: "mercado", nome: "Mercado", cor: "--c2" },
  { id: "alimentacao", nome: "Comer fora", cor: "--c3" },
  { id: "transporte", nome: "Transporte", cor: "--c6" },
  { id: "moradia", nome: "Moradia", cor: "--c1" },
  { id: "lazer", nome: "Lazer", cor: "--c7" },
  { id: "assinaturas", nome: "Assinaturas", cor: "--c5" },
  { id: "saude", nome: "Saúde", cor: "--c4" },
  { id: "compras", nome: "Compras", cor: "--c3" },
  { id: "outros", nome: "Outros", cor: "--c8" },
];

const doisDigitos = (n) => String(n).padStart(2, "0");

export const categoriaDe = (id) => CATEGORIAS.find((c) => c.id === id) ?? CATEGORIAS.at(-1);

export const formatarBRL = (valor) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const arredondar = (valor) => Math.round(valor * 100) / 100;

/** Lê um valor digitado no padrão brasileiro: "1.234,56", "1.500", "12,5" ou "12.50". */
export function lerValor(texto) {
  const limpo = String(texto ?? "").replace(/\s|R\$/g, "");
  if (!limpo) return Number.NaN;
  const pontoDeMilhar = /^\d{1,3}(\.\d{3})+$/.test(limpo);
  if (limpo.includes(",") || pontoDeMilhar) {
    return Number(limpo.replaceAll(".", "").replace(",", "."));
  }
  return Number(limpo);
}

/** Data local no formato AAAA-MM-DD. */
export const dataISO = (d = new Date()) =>
  `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;

/** Transforma "AAAA-MM" em um número sequencial, para somar e comparar meses. */
export function indiceMes(mes) {
  const [ano, m] = mes.split("-").map(Number);
  return ano * 12 + m - 1;
}

export const mesDoIndice = (i) => `${Math.floor(i / 12)}-${doisDigitos((i % 12) + 1)}`;

export const somarMeses = (mes, n) => mesDoIndice(indiceMes(mes) + n);

export const ultimoDiaDoMes = (mes) => {
  const [ano, m] = mes.split("-").map(Number);
  return new Date(ano, m, 0).getDate();
};

export const diaFechamento = (cfg, mes) =>
  Number(cfg?.fechamento?.[mes] ?? cfg?.padrao ?? DIA_FECHAMENTO_PADRAO);

/**
 * Em qual fatura cai uma compra. A fatura leva o nome do mês em que vence (dia 1º).
 * Até o dia do fechamento, entra na do mês seguinte; depois disso, na outra.
 */
export function faturaDe(data, cfg) {
  const mes = data.slice(0, 7);
  const dia = Number(data.slice(8, 10));
  return somarMeses(mes, dia <= diaFechamento(cfg, mes) ? 1 : 2);
}

/** Primeiro e último dia de compra de uma fatura, no formato DD/MM. */
export function periodoDaFatura(fatura, cfg) {
  const mesInicio = somarMeses(fatura, -2);
  const mesFim = somarMeses(fatura, -1);
  const escrever = (mes, dia) => `${doisDigitos(dia)}/${mes.slice(5, 7)}`;
  const diaInicio = diaFechamento(cfg, mesInicio) + 1;
  const diaFim = Math.min(diaFechamento(cfg, mesFim), ultimoDiaDoMes(mesFim));
  return {
    inicio:
      diaInicio > ultimoDiaDoMes(mesInicio)
        ? escrever(mesFim, 1)
        : escrever(mesInicio, diaInicio),
    fim: escrever(mesFim, diaFim),
  };
}

export const fixoAtivo = (fixo, mes) =>
  indiceMes(mes) >= indiceMes(fixo.inicio) &&
  (!fixo.fim || indiceMes(mes) <= indiceMes(fixo.fim));

/** Número da parcela que cai no mês, começando em 1. */
export const numeroDaParcela = (item, mes) => indiceMes(mes) - indiceMes(item.inicio) + 1;

/** Quanto já entrou e quanto falta de um empréstimo. */
export function situacaoEmprestimo(emprestimo) {
  const parcela = arredondar(emprestimo.total / emprestimo.parcelas);
  const quantas = (emprestimo.recebidas ?? []).length;
  // Com todas as parcelas pagas está quitado, mesmo que a divisão não seja exata (100 em 3x).
  const quitado = quantas >= emprestimo.parcelas;
  const recebido = quitado
    ? emprestimo.total
    : Math.min(emprestimo.total, arredondar(parcela * quantas));
  return { parcela, quantas, quitado, recebido, resta: arredondar(emprestimo.total - recebido) };
}

const somar = (lista) => arredondar(lista.reduce((total, item) => total + item.valor, 0));

/** Junta tudo o que aparece em uma fatura: gastos, fixos, totais e divisão por categoria. */
export function resumoDaFatura(itens, fatura, cfg) {
  const gastos = itens
    .filter((i) => i.tipo === "gasto" && faturaDe(i.data, cfg) === fatura)
    .sort((a, b) => b.data.localeCompare(a.data) || (b.ts ?? 0) - (a.ts ?? 0));
  const fixos = itens
    .filter((i) => i.tipo === "fixo" && fixoAtivo(i, fatura))
    .sort((a, b) => b.valor - a.valor);

  const totalFixos = somar(fixos);
  const totalDia = somar(gastos);
  const total = arredondar(totalFixos + totalDia);

  const porCategoria = {};
  for (const item of [...fixos, ...gastos]) {
    const { id } = categoriaDe(item.cat);
    porCategoria[id] = arredondar((porCategoria[id] ?? 0) + item.valor);
  }
  const categorias = Object.entries(porCategoria)
    .map(([id, valor]) => ({ id, valor, percentual: total ? (valor / total) * 100 : 0 }))
    .sort((a, b) => b.valor - a.valor);

  return { gastos, fixos, totalFixos, totalDia, total, categorias };
}

/** Dados fictícios da demonstração (endereço com ?exemplo). */
export function dadosDeExemplo(hoje, cfg) {
  const fatura = faturaDe(hoje, cfg);
  return [
    { id: "e1", tipo: "gasto", valor: 86.4, cat: "mercado", desc: "Feira da semana", data: hoje },
    { id: "e2", tipo: "gasto", valor: 32, cat: "alimentacao", desc: "Almoço", data: hoje },
    {
      id: "e3", tipo: "fixo", valor: 55.9, cat: "assinaturas", desc: "Streaming",
      inicio: somarMeses(fatura, -6), fim: null,
    },
    {
      id: "e4", tipo: "fixo", valor: 120, cat: "compras", desc: "Fone parcelado",
      inicio: somarMeses(fatura, -3), fim: somarMeses(fatura, 6), parcelas: 10,
    },
    {
      id: "e5", tipo: "emprestimo", pessoa: "Amigo (exemplo)", desc: "Ingressos", total: 400,
      parcelas: 4, inicio: somarMeses(fatura, -1), recebidas: [somarMeses(fatura, -1)],
    },
  ];
}

// ---------- Backup ----------
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const DIA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const positivo = (n) => Number.isFinite(n) && n > 0;
const inteiroPositivo = (n) => Number.isInteger(n) && n > 0;
const texto = (t) => (typeof t === "string" ? t : "");

/** Confere um item do backup e copia só os campos conhecidos. Devolve null se for inválido. */
function lerItem(i) {
  if (!i || typeof i.id !== "string" || !i.id) return null;
  const base = { id: i.id, ts: Number.isFinite(i.ts) ? i.ts : 0, tipo: i.tipo, desc: texto(i.desc) };
  if (i.tipo === "gasto" && positivo(i.valor) && DIA.test(i.data)) {
    return { ...base, valor: i.valor, cat: categoriaDe(i.cat).id, data: i.data };
  }
  if (i.tipo === "fixo" && positivo(i.valor) && MES.test(i.inicio) && (!i.fim || MES.test(i.fim))) {
    const fixo = { ...base, valor: i.valor, cat: categoriaDe(i.cat).id, inicio: i.inicio, fim: i.fim || null };
    return inteiroPositivo(i.parcelas) ? { ...fixo, parcelas: i.parcelas } : fixo;
  }
  if (i.tipo === "emprestimo" && positivo(i.total) && inteiroPositivo(i.parcelas) && MES.test(i.inicio)) {
    const recebidas = Array.isArray(i.recebidas) ? i.recebidas.filter((m) => MES.test(m)) : [];
    return { ...base, pessoa: texto(i.pessoa), total: i.total, parcelas: i.parcelas, inicio: i.inicio, recebidas };
  }
  return null;
}

const diaValido = (d) => Number.isInteger(d) && d >= 1 && d <= 31;

export const gerarBackup = (estado) =>
  JSON.stringify({ app: "app-gastos-financeiros", versao: 1, ...estado }, null, 2);

/** Lê o texto de um backup. Lança erro se não for um arquivo deste app. */
export function lerBackup(conteudo) {
  const dados = JSON.parse(conteudo);
  if (dados?.app !== "app-gastos-financeiros" || !Array.isArray(dados.itens)) {
    throw new Error("Este arquivo não é um backup do app.");
  }
  const itens = dados.itens.map(lerItem).filter(Boolean);
  const fechamento = Object.fromEntries(
    Object.entries(dados.cfg?.fechamento ?? {}).filter(([mes, dia]) => MES.test(mes) && diaValido(dia)),
  );
  const cfg = { fechamento };
  if (diaValido(dados.cfg?.padrao)) cfg.padrao = dados.cfg.padrao;
  return { itens, cfg, ignorados: dados.itens.length - itens.length };
}

/** Junta o backup ao que já existe. Item com o mesmo id é substituído, então importar duas vezes não duplica. */
export function juntarBackup(estado, backup) {
  const novos = new Set(backup.itens.map((i) => i.id));
  return {
    itens: [...estado.itens.filter((i) => !novos.has(i.id)), ...backup.itens],
    cfg: {
      ...estado.cfg, ...backup.cfg,
      fechamento: { ...estado.cfg.fechamento, ...backup.cfg.fechamento },
    },
  };
}
