import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  arredondar, categoriaDe, dadosDeExemplo, dataISO, diaFechamento, faturaDe, fixoAtivo,
  formatarBRL, gerarBackup, juntarBackup, lerBackup, lerValor, numeroDaParcela, periodoDaFatura, resumoDaFatura, situacaoEmprestimo,
  somarMeses, ultimoDiaDoMes,
} from "../src/regras.js";

const cfg = { padrao: 25 };

describe("valores em reais", () => {
  const casos = [
    ["12,50", 12.5], ["12.50", 12.5], ["1.234,56", 1234.56], ["R$ 80", 80],
    ["1.500", 1500], ["1.234.567", 1234567],
  ];
  for (const [texto, esperado] of casos) {
    it(`lê "${texto}" como ${esperado}`, () => assert.equal(lerValor(texto), esperado));
  }

  it("não aceita vazio nem letras", () => {
    for (const texto of ["", null, "abc"]) assert.ok(Number.isNaN(lerValor(texto)));
  });

  it("formata e arredonda centavos", () => {
    assert.equal(formatarBRL(1234.5).replace(/\s/g, " "), "R$ 1.234,50");
    assert.equal(arredondar(0.1 + 0.2), 0.3);
  });
});

describe("datas e meses", () => {
  it("soma meses virando o ano nos dois sentidos", () => {
    assert.equal(somarMeses("2026-12", 1), "2027-01");
    assert.equal(somarMeses("2027-01", -1), "2026-12");
  });

  it("conhece o último dia do mês, inclusive em ano bissexto", () => {
    assert.equal(ultimoDiaDoMes("2027-02"), 28);
    assert.equal(ultimoDiaDoMes("2028-02"), 29);
  });

  it("escreve a data local", () => assert.equal(dataISO(new Date(2027, 0, 5)), "2027-01-05"));
});

describe("fatura do cartão", () => {
  it("compra no dia do fechamento entra na próxima fatura", () =>
    assert.equal(faturaDe("2026-11-25", cfg), "2026-12"));

  it("compra depois do fechamento pula para a fatura seguinte", () =>
    assert.equal(faturaDe("2026-11-26", cfg), "2027-01"));

  it("um mês pode ter dia de fechamento próprio", () => {
    const especial = { padrao: 25, fechamento: { "2026-11": 23 } };
    assert.equal(diaFechamento(especial, "2026-11"), 23);
    assert.equal(faturaDe("2026-11-24", especial), "2027-01");
  });

  it("usa o dia padrão sem configuração", () => assert.equal(diaFechamento(undefined, "2026-11"), 25));

  it("mostra o período de compras", () => {
    assert.deepEqual(periodoDaFatura("2027-01", cfg), { inicio: "26/11", fim: "25/12" });
    assert.deepEqual(periodoDaFatura("2027-03", { padrao: 31 }), { inicio: "01/02", fim: "28/02" });
  });
});

describe("gastos fixos e parcelas", () => {
  const parcelado = { inicio: "2026-11", fim: "2027-01", parcelas: 3 };

  it("aparece só entre a primeira e a última parcela", () => {
    const ativos = ["2026-10", "2026-11", "2027-01", "2027-02"].map((m) => fixoAtivo(parcelado, m));
    assert.deepEqual(ativos, [false, true, true, false]);
  });

  it("sem fim, continua para sempre", () =>
    assert.ok(fixoAtivo({ inicio: "2026-01", fim: null }, "2030-01")));

  it("conta o número da parcela", () => assert.equal(numeroDaParcela(parcelado, "2027-01"), 3));
});

describe("dinheiro emprestado", () => {
  it("calcula quanto falta", () => {
    const s = situacaoEmprestimo({ total: 400, parcelas: 4, recebidas: ["2026-11"] });
    assert.deepEqual(s, { parcela: 100, quantas: 1, quitado: false, recebido: 100, resta: 300 });
  });

  it("fica quitado mesmo quando a divisão não é exata", () => {
    const s = situacaoEmprestimo({ total: 100, parcelas: 3, recebidas: ["a", "b", "c"] });
    assert.equal(s.quitado, true);
    assert.equal(s.resta, 0);
  });

  it("aceita empréstimo sem parcelas recebidas", () =>
    assert.equal(situacaoEmprestimo({ total: 50, parcelas: 1 }).resta, 50));
});

describe("resumo da fatura", () => {
  const itens = [
    { tipo: "gasto", valor: 30, cat: "mercado", data: "2026-12-01", ts: 1 },
    { tipo: "gasto", valor: 20, cat: "mercado", data: "2026-12-01", ts: 2 },
    { tipo: "gasto", valor: 99, cat: "lazer", data: "2026-12-28" },
    { tipo: "fixo", valor: 50, cat: "assinaturas", inicio: "2026-01", fim: null },
    { tipo: "emprestimo", total: 500, parcelas: 5, inicio: "2026-12" },
  ];

  it("soma só o que é desta fatura e deixa empréstimos de fora", () => {
    const r = resumoDaFatura(itens, "2027-01", cfg);
    assert.equal(r.totalDia, 50);
    assert.equal(r.totalFixos, 50);
    assert.equal(r.total, 100);
    assert.deepEqual(r.gastos.map((g) => g.valor), [20, 30]);
  });

  it("divide por categoria", () => {
    const { categorias } = resumoDaFatura(itens, "2027-01", cfg);
    assert.deepEqual(categorias.map((c) => [c.id, c.percentual]), [["assinaturas", 50], ["mercado", 50]]);
  });

  it("funciona sem nenhum item", () => {
    const r = resumoDaFatura([], "2027-01", cfg);
    assert.equal(r.total, 0);
    assert.deepEqual(r.categorias, []);
  });

  it("categoria desconhecida vira Outros", () => assert.equal(categoriaDe("xyz").id, "outros"));

  it("os exemplos aparecem na fatura atual em qualquer dia do mês", () => {
    for (const hoje of ["2026-12-01", "2026-12-29"]) {
      const r = resumoDaFatura(dadosDeExemplo(hoje, cfg), faturaDe(hoje, cfg), cfg);
      assert.equal(r.gastos.length, 2);
      assert.equal(r.fixos.length, 2);
    }
  });
});

describe("backup", () => {
  const itens = [
    { id: "a", ts: 1, tipo: "gasto", desc: "Pão", valor: 8, cat: "mercado", data: "2026-12-01" },
    { id: "b", ts: 2, tipo: "fixo", desc: "TV", valor: 50, cat: "lazer", inicio: "2026-01", fim: null },
    { id: "c", ts: 3, tipo: "fixo", desc: "Mesa", valor: 90, cat: "compras", inicio: "2026-11", fim: "2027-01", parcelas: 3 },
    { id: "d", ts: 4, tipo: "emprestimo", desc: "Show", pessoa: "Ana", total: 100, parcelas: 2, inicio: "2026-12", recebidas: ["2026-12"] },
  ];
  const estado = { itens, cfg: { padrao: 24, fechamento: { "2026-11": 23 } } };

  it("exporta e importa sem perder nada", () => {
    const lido = lerBackup(gerarBackup(estado));
    assert.deepEqual(lido, { ...estado, ignorados: 0 });
  });

  it("deixa itens inválidos de fora e avisa quantos", () => {
    const ruins = [null, { id: "x", tipo: "gasto", valor: -1, data: "2026-12-01" }, { id: "y", tipo: "outro" }];
    const lido = lerBackup(gerarBackup({ itens: [...itens, ...ruins], cfg: { padrao: 99 } }));
    assert.equal(lido.itens.length, 4);
    assert.equal(lido.ignorados, 3);
    assert.equal(lido.cfg.padrao, undefined);
  });

  it("recusa arquivo que não é do app", () => {
    assert.throws(() => lerBackup("{}"));
    assert.throws(() => lerBackup("isto não é json"));
  });

  it("importar duas vezes não duplica e mantém o que já existia", () => {
    const atual = { itens: [{ id: "z", tipo: "gasto" }], cfg: {} };
    const uma = juntarBackup(atual, lerBackup(gerarBackup(estado)));
    const duas = juntarBackup(uma, lerBackup(gerarBackup(estado)));
    assert.equal(uma.itens.length, 5);
    assert.deepEqual(duas, uma);
  });
});
