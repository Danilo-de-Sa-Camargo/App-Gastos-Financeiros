# Gastos Financeiros

[![CI/CD](https://github.com/Danilo-de-Sa-Camargo/App-Gastos-Financeiros/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/Danilo-de-Sa-Camargo/App-Gastos-Financeiros/actions/workflows/ci-cd.yml)
[![Health check](https://github.com/Danilo-de-Sa-Camargo/App-Gastos-Financeiros/actions/workflows/healthcheck.yml/badge.svg)](https://github.com/Danilo-de-Sa-Camargo/App-Gastos-Financeiros/actions/workflows/healthcheck.yml)

App web para anotar gastos, parcelas e dinheiro emprestado pelo celular. A cada mudança no código, uma pipeline testa, analisa, empacota e publica o app.

**App no ar:** https://danilo-de-sa-camargo.github.io/App-Gastos-Financeiros/

Os dados ficam só no navegador de quem usa. O app abre zerado. Para ver com dados fictícios, use https://danilo-de-sa-camargo.github.io/App-Gastos-Financeiros/?exemplo

## Pipeline

```mermaid
flowchart LR
  A[Push na main] --> B[Testes]
  B --> C[SonarQube Cloud]
  B --> D[Imagem Docker]
  C --> E[Deploy no GitHub Pages]
  D --> E
  F[Health check a cada 30 min] -.-> E
```

| Etapa | O que faz | Quando barra o deploy |
|---|---|---|
| Testes | Roda os testes das regras de cálculo | Teste falhou ou cobertura abaixo de 90% |
| SonarQube Cloud | Procura bugs, falhas de segurança e código ruim | Quality Gate reprovado |
| Docker | Constrói a imagem, sobe o container e confere se responde | Container não respondeu |
| Deploy | Publica no GitHub Pages | – |
| Health check | Visita o app a cada 30 minutos | – (a execução falha se o app cair) |

A imagem Docker é publicada no GitHub Container Registry. O site no ar é servido pelo GitHub Pages, a partir dos mesmos arquivos.

## Rodar no computador

Roda os testes (precisa do Node 22.8 ou mais novo):

```bash
npm test
```

Constrói a imagem e abre o app em http://localhost:8080:

```bash
docker build -t app-gastos-financeiros .
docker run --rm -p 8080:8080 app-gastos-financeiros
```

## Decisões

- **Sem dependências npm:** o app usa JavaScript puro e os testes usam o executor do próprio Node. Menos coisas para atualizar e menos risco de segurança.
- **Regras separadas da tela:** `regras.js` só calcula, então dá para testar sem abrir navegador.
- **Health check no GitHub Actions:** gratuito e suficiente para saber se o app está de pé. O agendamento pode atrasar e não guarda métricas.

## Próximos passos

- [ ] Verificar falhas de segurança da imagem com Trivy
- [ ] Publicar o container no Google Cloud Run
- [ ] Monitorar com Google Cloud Monitoring e definir um SLO
