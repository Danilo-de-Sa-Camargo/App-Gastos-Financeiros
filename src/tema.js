// Aplica o tema salvo antes de a página aparecer, para não piscar. O padrão é o escuro.
(() => {
  const CHAVE = "app-gastos-financeiros-tema";
  const raiz = document.documentElement;

  const ler = () => {
    try {
      return localStorage.getItem(CHAVE);
    } catch {
      return null; // Armazenamento bloqueado: usa o padrão.
    }
  };

  const aplicar = (tema) => {
    raiz.dataset.tema = tema;
    document.querySelector('meta[name="theme-color"]').content = tema === "claro" ? "#eef1f6" : "#0f1320";
  };

  aplicar(ler() === "claro" ? "claro" : "escuro");

  document.addEventListener("DOMContentLoaded", () => {
    const botao = document.getElementById("tema");
    const escrever = () => {
      const outro = raiz.dataset.tema === "claro" ? "Escuro" : "Claro";
      document.getElementById("temaTexto").textContent = outro;
      botao.title = `Mudar para o modo ${outro.toLowerCase()}`;
    };
    escrever();
    botao.addEventListener("click", () => {
      const novo = raiz.dataset.tema === "claro" ? "escuro" : "claro";
      aplicar(novo);
      escrever();
      try {
        localStorage.setItem(CHAVE, novo);
      } catch {
        // Sem armazenamento, a escolha vale só até fechar a página.
      }
    });
  });
})();
