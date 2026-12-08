<div align="center">

# AportFy

**Controle financeiro pessoal e de casal, com carteira de investimentos e dados em tempo real.**

![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?logo=javascript&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?logo=firebase&logoColor=black)
![Chart.js](https://img.shields.io/badge/Chart.js-FF6384?logo=chartdotjs&logoColor=white)
![Vitest](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)
![Vercel](https://img.shields.io/badge/deploy-Vercel-000000?logo=vercel&logoColor=white)

</div>

---

## Sumário

- [Sobre](#sobre)
- [Funcionalidades](#funcionalidades)
- [Stack](#stack)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Como rodar localmente](#como-rodar-localmente)
- [Configuração](#configuração)
- [Modelo de dados](#modelo-de-dados)
- [Segurança](#segurança)
- [Testes](#testes)
- [Deploy](#deploy)
- [Decisões de projeto](#decisões-de-projeto)
- [Limitações conhecidas](#limitações-conhecidas)
- [Licença](#licença)

## Sobre

O AportFy reúne em um só painel o dia a dia financeiro (receitas, despesas, metas e orçamento) e o acompanhamento de uma carteira de investimentos — compras, vendas, proventos, histórico de movimentações e um diagnóstico da saúde da carteira —, com atualização em tempo real via Firestore. Funciona em dois modos: **Pessoal** (dados só seus) e **Casal** (dados compartilhados com outra pessoa).

É um app [Next.js](https://nextjs.org): uma página estática (as telas em HTML e a lógica em JavaScript puro, ES Modules em `public/js`) e funções serverless em `pages/api` para o que precisa de servidor (cotações, proventos, notícias, notificações e IA). As telas não usam componentes React.

## Funcionalidades

**Dashboard**
- **Patrimônio:** soma os saldos que você informa em cada conta (Nubank, PicPay…, pelo lápis em "Contas") com a carteira a preço de hoje, e mostra o resultado da carteira, o próximo provento e quanto você já investiu mês a mês.
- KPIs de saldo, receitas, despesas e progresso de metas, com comparação em relação ao mês anterior.
- Filtro por mês/ano ou **Todos os meses** (acumulado). Ao escolher um mês, o saldo mostra o resultado daquele mês.
- Fluxo de caixa dos últimos 6 meses e despesas por categoria do período selecionado.
- **Saldo projetado do mês:** quanto deve sobrar no fim do mês, somando o que já entrou e saiu com o que ainda vai entrar e sair (transações com data futura, recorrências, contas e faturas a vencer), com a lista dos próximos lançamentos. Avisa o dia em que o saldo do mês fica negativo (e o ponto mais baixo) e estima o **mês que vem** (receitas, contas fixas, faturas e gastos variáveis pela média).
- **Reserva de emergência:** quantos meses de despesas a sua reserva cobre (média dos últimos 3 meses) e quanto falta para a meta (3, 6, 9 ou 12 meses). Você escolhe onde está a reserva: metas, investimentos e/ou um valor digitado.
- **Primeiros passos:** para quem está começando, um roteiro curto (primeira transação, primeiro investimento, metas de alocação, instalar o app) que some quando tudo é feito ou ao dispensar.
- **Central de alertas** (sino no cabeçalho): proventos a receber e recebidos, orçamentos estourando, metas perto do prazo, cotações desatualizadas, problemas de saúde da carteira e pedidos de entrada no Modo Casal.

**Transações**
- Cadastro, edição e exclusão de receitas e despesas.
- Filtros por tipo, categoria e mês, busca por texto e paginação ("Carregar mais").
- Total gasto do período filtrado.
- **Transações recorrentes** lançadas automaticamente todo mês, na data configurada.

**Contas e Cartões**
- **Contas a pagar** com vencimento, categoria e situação (vencida, vence em breve, a pagar, paga). Podem ser únicas, **mensais** (ao pagar, a do mês seguinte já é criada) ou **parceladas** (uma conta por mês).
- Ao marcar como paga, a despesa entra sozinha nas transações; dá para desfazer.
- **Cartões de crédito** com dia de fechamento, vencimento e limite. Compras **parceladas** em até 72x: cada parcela cai na fatura certa (compras a partir do fechamento vão para a fatura seguinte).
- **Faturas** mês a mês (aberta, fechada, vencida, paga), limite usado e disponível. Pagar a fatura lança **uma despesa por categoria** (a lista não enche de parcelas), então orçamentos e relatórios continuam certos.
- Contas e faturas vencendo ou vencidas aparecem no sino e nas notificações.

**Metas e Orçamento**
- Metas com valor-alvo, progresso e prazo.
- Limite de gasto por categoria, com acompanhamento do consumo no mês.

**Investimentos**
- **Importar B3:** lê o CSV de negociações da Área do Investidor (Extratos > Negociação, salvo como CSV), recalcula preço médio, compras e vendas, e não duplica se importar o mesmo arquivo de novo. Só ações e FIIs.
- **Compartilhar:** gera uma imagem 1080x1080 da carteira com percentuais por categoria, sem valores em reais.
- Carteira por ativo, com preço médio recalculado a cada nova compra do mesmo ativo.
- **Indicadores da carteira:** DY, P/VP, P/L, ROE e vacância dos seus FIIs e ações (Fundamentus), com médias ponderadas pelo valor de cada posição e peso de cada ativo. ETFs cadastrados como ações entram com retorno de 12 meses e volatilidade. Clique no ativo para abrir a ficha.
- **Vendas:** registro de venda parcial ou total com o lucro/prejuízo realizado (o preço médio não muda na venda). Posições vendidas por completo saem da carteira, mas continuam no Histórico.
- Cotações automáticas de **Ações e FIIs da B3** (Brapi) e de **Criptomoedas** em reais (Binance, com a CoinGecko como reserva), com fallback para o último preço salvo.
- **Carteira × Mercado:** quanto o seu dinheiro teria rendido se cada aporte (e cada venda) tivesse ido para o **CDI**, o **Ibovespa** ou o **IFIX** nas mesmas datas, comparado ao resultado real da carteira.
- **Aportes mensais:** quanto foi investido em cada um dos últimos 12 meses, com média e filtro por ativo.
- Evolução do capital por categoria, alocação da carteira e detalhe do ativo com histórico de preço.
- Busca, filtros por categoria e ativo e ordenação, aplicados a tabela, indicadores e gráficos.

**Proventos** (dividendos, JCP e rendimentos)
- **Recebidos e a receber:** painel com os proventos já pagos e os já anunciados de Ações e FIIs (dados da B3), com abas, filtro por mês e total de cada lado. O valor é o provento por cota × as cotas que você tinha na data-com; o JCP é calculado líquido de 15% de IR.
- **Importação automática:** os pagos são lançados sozinhos. O que você excluir não volta; o botão "Importar da B3" força uma nova busca.
- **Calendário de proventos:** visão mensal com os dias de pagamento, total recebido e a receber do mês e o detalhe de cada dia.
- Gráfico mensal com o recebido e o que ainda vai cair, histórico com filtro por mês, registro manual e yield on cost.

**Histórico**
- Linha do tempo de compras, vendas e proventos, agrupada por mês, no estilo de extrato.
- Filtros por tipo (compras, vendas, proventos), ativo, mês e busca, com totais comprados, vendidos, proventos recebidos e resultado das vendas.
- **Exportar CSV** do que está filtrado (Excel em português) e **IR estimado nas vendas**: ações isentas até R$ 20 mil vendidos no mês, 15% do lucro acima disso; FIIs 20% do lucro. É estimativa mensal, sem compensar prejuízos de outros meses; confira o DARF.
- **Informe para o Imposto de Renda:** bens e direitos em 31/12 pelo custo de aquisição (grupo/código e discriminação pronta para copiar), proventos isentos, JCP (tributação exclusiva) e vendas do ano, com exportação em CSV. É apoio para preencher: confira com o informe da corretora.

**Radar do Mercado** (antiga aba Notícias)
- **Índices:** Ibovespa e IFIX com o valor, a variação do dia, de 30 dias e de 12 meses.
- **Altas e baixas do dia** de Ações e de FIIs. Só entram papéis com bom volume de negociação (variação de papel parado não significa nada); FIIs vêm separados de ETFs.
- **Renda fixa e Tesouro:** ranking do que cada opção rende por ano já com IR (Tesouro Selic, IPCA+ e Prefixado com as taxas do dia; CDB e LCI/LCA como exemplos em % do CDI; poupança), com Selic, CDI e IPCA de 12 meses, e o % do CDI que um CDB precisa pagar para empatar com uma LCI/LCA. É estimativa para 1 a 2 anos, não recomendação nem oferta real de banco.
- **Notícias:** *Minha Carteira* (filtradas pelos seus ativos, Alpha Vantage) e *Manchetes* (mercado em pt-BR, Google News RSS).

**Análise**
- Ranking de **FIIs**, **ações** e **ETFs** da B3 com filtros (DY, P/VP, P/L, ROE, vacância, dívida/PL, liquidez, segmento ou classe, busca por ticker) e ordenação por qualquer coluna. Ativos que você já tem aparecem com ★.
- **ETFs:** os mais negociados, por classe (ações Brasil, exterior, renda fixa, ouro, dólar, cripto), com retorno de 1, 6 e 12 meses, volatilidade e maior queda do último ano (`/api/etfs`, Brapi + Yahoo Finance). ETF não tem P/L nem DY como ações e FIIs, então a comparação é por desempenho e risco.
- **Favoritos e alertas:** o marcador ao lado do ticker (ou na ficha) guarda o ativo na aba *Favoritos*. Na ficha de FIIs, ações e ETFs (cotação, retorno de 12 meses e volatilidade) dá para criar alertas (por exemplo "P/VP abaixo de 0,90" ou "DY acima de 12%"): o aviso chega no celular uma vez por dia de manhã, com o último fechamento, e só repete quando a condição sai e volta. Precisa das notificações ativadas.
- **Comparar:** marque de 2 a 4 ativos (de qualquer aba) e clique em *Comparar* para ver os indicadores lado a lado, com o melhor de cada linha em verde, e o preço do último ano na mesma escala.
- **Ficha do ativo:** clique no ticker para abrir cotação, gráfico de 1 ano (Yahoo Finance, `/api/ativo`), variações, indicadores e proventos dos últimos 12 meses (B3).
- Dados do Fundamentus (`/api/fundamentos`, raspagem das tabelas públicas, cache de 6 h), referentes ao último fechamento. São indicadores, não recomendação de compra ou venda.

**Relatórios**
- Receitas, despesas e economia líquida por mês/ano ou acumulado, maiores categorias e maiores despesas, e fluxo de caixa de 12 meses.
- **Exportar:** CSV das transações do período (abre direto no Excel, com vírgula decimal) e PDF do relatório (pela impressão do navegador, só com a aba Relatórios, em fundo branco).
- **Comparativo com o mês anterior** por categoria, **regra 50/30/20**, **gastos fora do padrão** (categoria 30% acima da média dos 3 meses anteriores) e **assinaturas e gastos fixos** (mesma despesa em 3+ meses, com custo por ano e aviso de "parou?").
- **Relatório anual:** totais, taxa de poupança, barras mês a mês, mapa de calor por categoria e os 10 maiores gastos.
- **Retrospectiva:** o mês em "stories" (quanto gastou, para onde foi, maior gasto, resultado e score).

**Extrato, calendário e conquistas**
- **Extrato** dia a dia com o saldo acumulado ao fim de cada dia, busca e filtros. **Importar OFX/CSV** do banco (Nubank conta e cartão, Inter e CSVs com data/valor/descrição): categoriza pela descrição, não duplica o que já existe e dá para desfazer.
- **Calendário financeiro:** transações, contas a pagar, faturas, recorrências previstas e proventos em cada dia do mês.
- **Score financeiro** mensal (0 a 100) com a evolução de 12 meses e **perfil de conquistas**: foto de perfil (fica salva na conta e aparece na barra lateral), nível e XP, vitrine com os ícones das medalhas ganhas e 42 conquistas em 4 raridades (Bronze, Prata, Ouro e Lendária) sobre controle, economia, investimentos, metas e planejamento: meses seguidos no azul, poupar 20% ou 40%, dias sem delivery, primeiros 10 mil, carteira diversificada, renda passiva, metas batidas, contas em dia e mais.

**Assistente** (aba própria no menu e botão ✦ no meio da barra do celular), ligado ao app inteiro
- Escreva em português e ele lança: *"fiz uma compra ontem no mercado de 50 reais, nela foi 20 em carne de gado e 30 em frango"* vira dois lançamentos; *"hoje recebi meu salário de 1500"* vira receita. Mostra a prévia editável antes de salvar e permite desfazer.
- **Comandos para o app inteiro:** receitas e despesas, contas a pagar (únicas, mensais ou parceladas) e pagamento delas, cartão e compra parcelada, meta e depósito nela, orçamento, recorrência, compra e venda de ativos e proventos.
- **Perguntas sobre os seus dados:** gastos, saldo, metas, contas, faturas, orçamento, proventos, score, assinaturas, previsão do mês que vem e dicas para economizar.
- **Análise da carteira:** melhores e piores ativos, onde aportar, alocação, renda passiva, risco, rentabilidade e saúde da carteira, com base nas suas metas. É educativo: não indica compra ou venda de ativo.
- **Mercado ao vivo:** cotação de ações, FIIs e cripto, variações, DY, P/VP, P/L, proventos, sua posição no ativo, comparação de até 3 ativos, Selic, CDI, IPCA, Tesouro Direto e Ibovespa/IFIX com as maiores altas e baixas.
- **Finanças e contas:** explica termos (CDI, FII, DY, come-cotas, FGC, IR…), calcula juros compostos, compara poupança, CDB, Tesouro Selic e LCI, diz quanto guardar para uma meta e faz porcentagens. Perguntas gerais são respondidas com um resumo da **Wikipédia** (só o assunto é enviado).
- **Modo local (sem chave nenhuma):** tudo acima roda no aparelho, de graça. Lembra do assunto ("e no mês passado?") e do que você pedir ("lembre que…").
- **Com IA grátis (opcional):** `GEMINI_API_KEY` (e `GROQ_API_KEY` de reserva). Responde perguntas de qualquer assunto e lê **foto ou PDF** (botão do clipe, PDF até 2,5 MB; o Groq não lê anexos).
- **Com Claude (opcional, pago):** `ANTHROPIC_API_KEY` tem prioridade sobre a IA grátis. Só neste caso a aba mostra a escolha de **modelo** (Haiku 5.5, Sonnet 5.5, Opus 5.5, Fable 5.2) e de **força do raciocínio**.
- A IA recebe a mensagem, o anexo e um resumo dos seus dados (enviados ao Google, Groq ou Anthropic). Só para quem está logado, com limite diário por usuário. Se a IA não estiver configurada, o modo local assume.
- **Conversas salvas na conta** (sempre no espaço pessoal), com uma lista na aba para reabrir ou apagar em qualquer aparelho.

**Saúde da Carteira**
- Nota de 0 a 100 com quatro componentes: alinhamento às metas por categoria, concentração por ativo, diversificação (número efetivo de ativos) e dependência de poucos pagadores de proventos.
- Diagnóstico com alertas, distribuição atual × meta por categoria e peso de cada ativo frente ao seu limite.
- **Onde aportar:** como dividir o próximo aporte entre categorias para se aproximar das metas, sem vender nada.
- **Projeção** em 1 a 30 anos com aporte mensal, valorização e dividend yield (pré-preenchidos com os dados reais da carteira), em cenários pessimista, base e otimista.
- **Independência financeira:** informe a renda mensal desejada e veja o patrimônio necessário para viver dos proventos (pelo dividend yield da projeção), quanto falta e em quanto tempo você chega lá com os aportes e a valorização da projeção.
- Metas de alocação configuráveis (perfis Conservador, Moderado e Arrojado como ponto de partida, ou personalizadas). A análise é educativa e não indica ativos específicos.

**Conta e dados**
- Login com e-mail e senha ou **com Google** (o e-mail já vem verificado, sem depender do e-mail de confirmação), perfil e redefinição de senha por e-mail (em Configurações). Contas novas exigem senha de 8+ caracteres com letras e números e **confirmação do e-mail** (um aviso no topo permite reenviar o link).
- **Excluir conta** (em Configurações): apaga todos os seus dados e a conta, pedindo a senha para confirmar.
- **Espaço do Casal**: o parceiro(a) usa o seu código para **pedir** entrada e você aprova ou recusa em Configurações; só quem você aprovar vê os mesmos dados no Modo Casal. As despesas lançadas no Modo Casal guardam quem pagou, e a aba Transações mostra o **acerto do casal**: as despesas são divididas meio a meio, o card diz quem deve a quem e *Marcar como acertado* zera a conta (receitas e despesas antigas, sem "quem pagou", ficam de fora). Para pedir entrada é preciso ter o e-mail confirmado.
- **Backup e restauração** de transações, metas, investimentos, proventos, **contas, cartões, compras e faturas** em arquivo `.json`. Ao restaurar, cartões ganham ids novos e as compras e faturas são religadas a eles.

**App e acessibilidade**
- **Menu agrupado** (Finanças, Investimentos, Relatórios) e, no celular, uma **barra inferior** com Início, Transações, Investir, Mais e o assistente no meio.
- **Instalável (PWA):** pode ser instalado no celular ou no computador e abre como aplicativo; a interface carrega mesmo sem internet e os dados já vistos ficam disponíveis offline (cache do Firestore).
- **Tema claro, escuro ou do sistema**, pelo botão no cabeçalho ou em Configurações.
- **Aparência personalizada** (Configurações > Aparência): 12 cores prontas ou qualquer cor para o modo Pessoal e para o Casal, e papel de parede (Aurora, Galáxia, Pôr do sol, Oceano, Floresta, Grafite, Sua cor ou uma imagem sua). Com papel de parede, os cartões viram vidro translúcido, com opacidade, desfoque e escurecimento do fundo ajustáveis. A galeria tem 78 fundos, incluindo 12 **animados que reagem ao mouse** (Aurora viva, Constelação, Velocidade da luz, Ondas de luz, Grade magnética, Vaga-lumes, Fluxo de cores, Bolhas, Chuva de dados, Synthwave, Galáxia viva e Ondulação; clique para ondas e bolhas estourarem), desenhados em canvas, que pausam com a aba escondida. Cores e fundo ficam salvos na conta e valem em todos os aparelhos (a imagem própria fica só no aparelho onde foi enviada).
- **Modo privacidade** (ícone de olho no cabeçalho): esconde todos os valores em reais e borra os gráficos, para usar o app em público. A escolha fica salva no aparelho.
- **Notificações** com o app fechado (Configurações → Notificações): uma vez por dia, de manhã, lembra das contas e faturas que vencem hoje ou amanhã (ou venceram ontem) e dos proventos que caem no dia seguinte, e avisa com 3 dias de antecedência das contas e faturas que vão vencer. Toda segunda-feira vem também o **resumo da semana** (quanto gastou, recebeu e quanto entrou de proventos) e, todo dia 1º, o **resumo do mês** que acabou (entrou, saiu, sobrou, maior categoria e score). Tocar na notificação abre a aba certa.
- Navegação por teclado (selects customizados, modais com Esc e foco preso), link "Pular para o conteúdo", rótulos para leitores de tela e respeito a "reduzir movimento".

## Stack

| Camada | Tecnologia |
| --- | --- |
| Interface | HTML5, [Tailwind CSS](https://tailwindcss.com) (compilado antes do deploy, sem rodar no navegador), [Phosphor Icons](https://phosphoricons.com) |
| Base | [Next.js](https://nextjs.org) (App Router para a página, `pages/api` para as funções serverless) |
| Lógica | JavaScript puro (ES Modules em `public/js`), ligado pela página do Next |
| Gráficos | [Chart.js](https://www.chartjs.org) |
| Autenticação e banco | Firebase Authentication e Cloud Firestore (tempo real via `onSnapshot`) |
| Cotações | [Brapi](https://brapi.dev) (B3), [Binance](https://www.binance.com) e [CoinGecko](https://www.coingecko.com) (cripto) |
| Índices | CDI do [Banco Central](https://www.bcb.gov.br) (SGS) e Ibovespa/IFIX da B3 |
| Proventos | API pública da [B3](https://www.b3.com.br) (Ações e FIIs), com a Brapi como reserva para Ações |
| Notícias | [Alpha Vantage](https://www.alphavantage.co) e Google News RSS |
| IA do assistente (opcional) | [Google Gemini](https://aistudio.google.com) e [Groq](https://console.groq.com) (planos grátis) ou [Claude](https://www.anthropic.com) (pago) |
| Notificações | [Firebase Cloud Messaging](https://firebase.google.com/docs/cloud-messaging) + Cron da Vercel |
| Testes | [Vitest](https://vitest.dev), [Playwright](https://playwright.dev) e GitHub Actions |
| Hospedagem | [Vercel](https://vercel.com) |

## Estrutura do projeto

```
.
├── app/                  # Next.js (App Router)
│   ├── layout.js         # <head>: metadados, fontes, ícones, Chart.js, CSS e pré-carga dos módulos
│   ├── page.js           # Página única: o HTML das telas + o carregador do app
│   ├── shell.html        # HTML de todas as telas (login, sidebar, views e modais)
│   ├── boot.js           # Liga public/js/app.js depois que o React monta a página
│   └── modules.js        # Lista os módulos de public/js para pré-carregar todos em paralelo
├── pages/api/            # Funções serverless (mesmos endereços /api/... de antes):
│   ├── proventos.js      #   proventos de Ações e FIIs na API da B3
│   ├── noticias.js       #   notícias por ticker (chave da Alpha Vantage no servidor)
│   ├── assistente.js     #   IA do assistente (Claude ou IA grátis), com login e limite diário
│   ├── brapi.js          #   proxy da Brapi (chave só no servidor + cache)
│   ├── mercado.js        #   altas/baixas (Brapi), Tesouro Direto e Selic/CDI/IPCA (Banco Central)
│   ├── erros.js          #   recebe erros do navegador e os põe nos Logs
│   ├── indices.js        #   CDI (Banco Central), Ibovespa e IFIX (B3)
│   ├── fundamentos.js, etfs.js, ativo.js  # indicadores de FIIs/ações, ETFs e ficha do ativo
│   └── notificacoes.js   #   Cron diário (Vercel): lembretes, resumos semanal e mensal e alertas de ativos
├── lib/                  # Código só do servidor: B3, Fundamentus, ETFs, Firebase Admin e IA grátis (free-ai.js)
├── public/               # Servido como está:
│   ├── js/
│   │   ├── app.js        #   ponto de entrada: reage ao login/logout e liga o resto
│   │   ├── app/          #   o "cérebro" do app (sessão, assinaturas do Firestore, ações por assunto)
│   │   ├── ui.js, ui/    #   interface dividida por área (dashboard, transações, investimentos...)
│   │   ├── calc.js       #   cálculos puros (sem DOM/Firebase), cobertos por testes
│   │   ├── auth.js, db.js, api.js, gate.js, format.js, news.js, push.js, errors.js...
│   │   └── firebase-config.js
│   ├── css/
│   │   ├── custom.css    #   animações, glassmorphism, temas e cores de modo
│   │   └── tailwind.css  #   GERADO por `npm run build:css` (não edite à mão)
│   ├── assets/images/    #   favicon e ícones do app
│   ├── manifest.webmanifest  # manifesto do PWA
│   └── sw.js             #   service worker: offline e notificações
├── tests/                # Vitest (cálculos, telas em jsdom, service worker, APIs), Playwright (e2e) e regras
├── tailwind.config.js    # Tema do Tailwind (paleta preta, verde neon e rosa no Casal)
├── tools/tailwind.css    # Entrada do Tailwind; a saída é public/css/tailwind.css
├── next.config.mjs       # Configuração do Next.js
├── vercel.json           # Framework, cabeçalhos de segurança/cache, região e cron
├── firestore.rules       # Regras de segurança do Firestore
├── firebase.json         # Emulador (testes das regras) e deploy das regras
└── package.json
```

## Como rodar localmente

```bash
git clone https://github.com/Henrique-konig/AportFy.git
cd AportFy
npm install
npm run dev        # http://localhost:3000 (com as rotas /api)
```

Para a versão de produção: `npm run build` e `npm start`. As funções que usam chaves (Brapi, notícias, notificações) precisam das variáveis de ambiente (veja abaixo); sem elas, respondem com erro e o resto do app funciona normalmente.

> **Mexeu em classes do Tailwind (em `app/` ou `public/js/`)?** Rode `npm run build:css` para regenerar o `public/css/tailwind.css` e **commite o arquivo junto** (o deploy serve o arquivo pronto). Se esquecer, o teste `tests/perf.test.js` falha e avisa.

## Configuração

### 1. Firebase (obrigatório)

1. Crie um projeto no [Firebase Console](https://console.firebase.google.com).
2. Em **Authentication**, habilite os métodos **E-mail/senha** e **Google** (Sign-in method → Google → Ativar, escolhendo o e-mail de suporte).
3. Em **Firestore Database**, crie o banco.
4. Em **Configurações do projeto**, copie as credenciais do app web para [`public/js/firebase-config.js`](public/js/firebase-config.js):

   ```js
   const firebaseConfig = {
     apiKey: "SUA_API_KEY",
     authDomain: "SEU_PROJETO.firebaseapp.com",
     projectId: "SEU_PROJECT_ID",
     storageBucket: "SEU_PROJETO.firebasestorage.app",
     messagingSenderId: "SEU_MESSAGING_SENDER_ID",
     appId: "SUA_APP_ID",
   };
   ```

5. Publique as regras de [`firestore.rules`](firestore.rules) em **Firestore Database → Regras**, ou via CLI:

   ```bash
   firebase deploy --only firestore:rules
   ```

### 2. Chaves de API (opcionais)

As chaves ficam **fora do código**: variáveis de ambiente da Vercel (Settings → Environment Variables), lidas só pelas funções em `pages/api/`. Depois de mudar uma variável, faça um novo deploy.

| Serviço | Onde configurar | Efeito sem a chave |
| --- | --- | --- |
| Brapi | Variável de ambiente `BRAPI_TOKEN` na Vercel (usada só por [`pages/api/brapi.js`](pages/api/brapi.js)) | Cotações de Ações e FIIs funcionam no plano gratuito, sem token. Com a chave, o limite é maior. A chave nunca vai para o código do site, e as respostas ficam em cache na rede da Vercel (vários usuários pedindo o mesmo ticker viram uma chamada). Os proventos vêm da B3; a Brapi só serve de reserva |
| Alpha Vantage | Variável de ambiente `ALPHA_VANTAGE_KEY` na Vercel (usada só por [`pages/api/noticias.js`](pages/api/noticias.js)) | A aba "Minha Carteira" de Notícias fica vazia e exibe um aviso |

> A Alpha Vantage tem limite de 25 requisições por dia no plano gratuito, por isso as respostas ficam em cache local por 3 horas.

### 3. IA do assistente (opcional)

Sem chave, o assistente funciona no modo local. Para ligar a IA, crie `FIREBASE_SERVICE_ACCOUNT` (obrigatória, confere o login; veja abaixo) e pelo menos uma das chaves:

| Variável | Para que serve |
| --- | --- |
| `GEMINI_API_KEY` | **Grátis.** Crie em aistudio.google.com → *Get API key*, **sem ativar o faturamento**. No plano grátis o Google pode usar as perguntas para melhorar os produtos dele. |
| `GROQ_API_KEY` | **Grátis**, reserva do Gemini. Crie em console.groq.com → API Keys, sem cartão. Não lê fotos nem PDF. |
| `ANTHROPIC_API_KEY` | **Paga** por uso. Crie em console.anthropic.com → API Keys. Quando existe, o app usa o Claude. |
| `GEMINI_MODEL`, `GROQ_MODEL` | Trocam o modelo (padrões `gemini-flash-latest` e `openai/gpt-oss-120b`). |
| `ASSISTANT_DAILY_LIMIT` | Mensagens por usuário por dia (padrão 60). |

### 4. Notificações (opcional)

O botão de ativar já funciona; para os lembretes diários serem **enviados**, a função agendada [`pages/api/notificacoes.js`](pages/api/notificacoes.js) precisa de duas variáveis de ambiente na Vercel:

| Variável | Como obter |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Firebase Console → Configurações do projeto → **Contas de serviço** → *Gerar nova chave privada*. Cole o **conteúdo inteiro** do JSON baixado como valor da variável. Esse arquivo dá acesso total ao projeto: não o coloque no repositório. |
| `CRON_SECRET` | Qualquer texto longo e aleatório (ex: gere com `openssl rand -hex 32`). A Vercel o envia no cron; chamadas sem ele são recusadas. |

O agendamento está no [`vercel.json`](vercel.json) (`0 11 * * *` = 8h de Brasília, uma vez por dia — o máximo do plano gratuito). Depois de configurar, faça um novo deploy. Para testar na hora, chame a função com o segredo:

```bash
curl -H "Authorization: Bearer SEU_CRON_SECRET" https://aportfy.vercel.app/api/notificacoes
```

A resposta mostra quantos usuários e envios houve. No iPhone, as notificações só funcionam com o app **instalado na tela de início** (iOS 16.4 ou mais novo).

## Modelo de dados

As coleções existem nos dois modos, `users/{userId}/…` (Pessoal) e `couples/{coupleId}/…` (Casal), exceto as marcadas como só em `users/{uid}`.

| Coleção | Conteúdo |
| --- | --- |
| `transactions` | Receitas e despesas (`description`, `amount`, `type`, `category`, `date`) |
| `recurrences` | Modelos de transações lançadas automaticamente todo mês |
| `goals` | Metas financeiras |
| `budgets` | Limite de gasto por categoria |
| `investments` | Posições da carteira, com `purchases` (compras), `sales` (vendas, com o preço médio da época) e `priceHistory` |
| `dividends` | Proventos recebidos (`ticker`, `type`, `amount`, `date`; os importados também guardam `rate`, `shares` e `exDate`) |
| `settings/portfolio` | Metas de alocação da Saúde da Carteira (`targets` por categoria, `maxAssetPct`, `minAssets`) |
| `settings/reserve` | Reserva de emergência (`sources`: metas/investimentos escolhidos, `extra`, `targetMonths`) |
| `bills` | Contas a pagar (`description`, `amount`, `dueDate`, `category`, `paid`, `paidAt`, `recurring`, `transactionId` da despesa gerada) |
| `cards` | Cartões (`name`, `limit`, `closingDay`, `dueDay`) |
| `cardPurchases` | Compras no cartão (`cardId`, `description`, `amount` total, `installments`, `purchaseDate`, `category`). As faturas são calculadas a partir delas |
| `cardInvoices` | Faturas pagas (id `cardId_YYYY-MM`, `paidAt`, `total`, `transactionIds` das despesas lançadas) |
| `pushTokens` | Só em `users/{uid}`: aparelhos com notificações ativadas |
| `watchlist` | Só em `users/{uid}`: favoritos e alertas (`ticker`, `kind`, `alerts`) |
| `chats` | Só em `users/{uid}`: conversas do assistente (`title`, `html`, `ctx`, `createdAt`, `updatedAt`) |

Datas são strings `YYYY-MM-DD`, o que simplifica filtros e agrupamentos por mês.

## Segurança

**O que o projeto já faz**

- As regras em [`firestore.rules`](firestore.rules) restringem as coleções pessoais ao próprio dono (`auth.uid == userId`) e as do casal aos membros do espaço. Tudo que não está nas regras é negado.
- **Validação dos dados:** além de *quem* grava, as regras conferem *o quê*: tipos, valores entre 0 e 1 trilhão, textos com limite de tamanho, tipo da transação (`income`/`expense`), dia da recorrência (1–31) etc. Um cliente alterado não grava lixo nem valores absurdos. Coleções desconhecidas não aceitam gravação.
- **Modo Casal com convite:** quem tem o código só cria um *pedido de entrada*; apenas o dono do espaço aprova (o doc do espaço só aceita membros novos vindos do dono e com pedido aberto). O pedido também exige **e-mail verificado** (`email_verified` do token).
- **Cadastro:** senha de 8 a 128 caracteres com letras e números, e e-mail de confirmação enviado na criação da conta. O login não aplica essa regra, para não trancar contas antigas.
- **Exclusão de conta:** pede a senha de novo (reautenticação), apaga todos os dados do Firestore (e o espaço de casal, se a pessoa for a única integrante), exclui o usuário e limpa o cache local do navegador.
- **Cabeçalhos HTTP** (`vercel.json`): `X-Content-Type-Options`, `X-Frame-Options: DENY` (sem embutir o site em outras páginas), `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy` e `Cross-Origin-Opener-Policy`.
- As credenciais do Firebase em `firebase-config.js` identificam o projeto e não são secretas; quem protege os dados são as regras do Firestore. As chaves da Brapi, Alpha Vantage e das IAs ficam só no servidor.
- **Mudou as regras? Publique-as.** O deploy do app não publica o `firestore.rules`: cole o arquivo em **Firestore Database → Regras → Publicar** (ou `firebase deploy --only firestore:rules`).
- Faça backups periódicos em **Configurações → Backup e Restauração**. A restauração **adiciona** os dados do arquivo e nunca apaga o que já existe (e passa pela mesma validação das regras).

**Ajustes no Firebase / Google Cloud (feitos pelo console, não pelo código)**

1. **Política de senha:** Firebase Console → Authentication → Settings → *Password policy*: exija mínimo de 8 caracteres (e, se quiser, maiúscula, número e símbolo). Vale para todas as contas novas, inclusive de quem chamar a API direto.
2. **Restringir a chave de API:** Google Cloud Console → APIs e serviços → Credenciais → a chave "Browser key" do projeto → *Restrições de aplicativo* → *Referenciadores HTTP*: `aportfy.vercel.app/*`, `ecofy-c332d.firebaseapp.com/*` e, para desenvolver, `localhost/*`. Em *Restrições de API*, deixe só Identity Toolkit, Token Service, Cloud Firestore e Firebase Installations/Analytics.
3. **Domínios autorizados:** Authentication → Settings → *Authorized domains*: deixe só `aportfy.vercel.app`, `ecofy-c332d.firebaseapp.com` e `localhost`.
4. **App Check** (opcional, recomendado): Firebase Console → App Check → registre o app web com **reCAPTCHA v3**, copie a *site key* para `APP_CHECK_SITE_KEY` em [`public/js/firebase-config.js`](public/js/firebase-config.js), publique o site e, só depois de ver o tráfego "verificado" no console, ative a **imposição** para Firestore e Authentication.
5. **Modelo de e-mail:** Authentication → Templates: ajuste o texto/idioma do e-mail de verificação e de redefinição de senha para português.

## Testes

```bash
npm install
npm test
```

`npm test` roda os testes do Vitest, sem Firebase nem rede:

- **Cálculos** ([`tests/calc.test.js`](tests/calc.test.js)): os cálculos financeiros ficam isolados em [`public/js/calc.js`](public/js/calc.js), sem DOM ou Firebase — métricas e preço médio, vendas e histórico, saúde da carteira, aportes, proventos e calendário, comparação com CDI/Ibovespa/IFIX, independência financeira, alertas, orçamento, recorrências, faturas e parcelas de cartão, contas a pagar, saldo projetado, reserva de emergência, CSV e lembretes.
- **Telas** ([`tests/ui.test.js`](tests/ui.test.js)): carrega o HTML real das telas (`app/shell.html`) num DOM simulado (jsdom) e exercita filtros, modais, abas e totais, além de conferir que todo id usado pelo `ui.js` existe no HTML. Pensado para pegar regressões como filtros que não reagem ou proventos duplicados. Também cobre tema, primeiros passos, acessibilidade (modais, teclado nos selects), contas e cartões, modo privacidade e exportação.
- **Service worker** ([`tests/sw.test.js`](tests/sw.test.js)): o que vai para o cache offline, o que sempre vem da rede (Firebase, APIs) e as notificações (exibir e abrir a aba certa).
- **Funções serverless** ([`tests/api.test.js`](tests/api.test.js), [`tests/brapi.test.js`](tests/brapi.test.js), [`tests/errors.test.js`](tests/errors.test.js)): o cron recusa chamadas sem o segredo; o proxy da Brapi só aceita pedidos conhecidos e nunca expõe a chave; o registro de erros limpa e limita o que recebe.
- **Assistente** (`tests/assistant-*.test.js`, [`tests/free-ai.test.js`](tests/free-ai.test.js)): comandos, respostas, análise da carteira, mercado, conversas salvas e a IA grátis.
- **Outros** (`insights`, `forecast-ir`, `palette`): extrato, conquistas, previsão, informe do IR e aparência.
- **Desempenho** ([`tests/gate.test.js`](tests/gate.test.js), [`tests/perf.test.js`](tests/perf.test.js)): o filtro dos avisos do Firestore e as otimizações de carregamento (CSS do Tailwind em dia, módulos pré-carregados, só os pesos de ícone usados, sem desfoque nos cartões).

**GitHub Actions** ([`.github/workflows/testes.yml`](.github/workflows/testes.yml)) roda `npm test` e os testes das regras (com o emulador) a cada push e pull request. Um X vermelho no commit indica que algo quebrou; em *Settings → Branches* dá para exigir os testes verdes antes de aceitar um pull request.

**Ponta a ponta** (Chromium de verdade, `npm run test:e2e`): o app inteiro abre num navegador, com o Firebase trocado por uma versão falsa em memória ([`tests/e2e/fakes`](tests/e2e/fakes)). Cobrem login, dados na tela, adicionar/excluir transação, pagar conta e fatura, cotações, Modo Casal, restauração de backup, exclusão de conta, importação de proventos, privacidade, tema, registro de erros e o **service worker de verdade** (instala, guarda o app e abre offline). Na primeira vez: `npm install` e `npx playwright install chromium`. Pegam o que o jsdom não vê, e foram a rede de segurança para dividir o `app.js` em módulos.

**Regras do Firestore** (precisam do emulador e de um JDK 21+ instalado):

```bash
npm run test:rules
```

Cobrem quem lê o quê, o fluxo de convite do Modo Casal (pedido, aprovação, recusa, e-mail verificado), a validação do formato dos dados de cada coleção e a exclusão da conta.

## Deploy

Conecte o repositório pelo [dashboard da Vercel](https://vercel.com/new) (ou `npm i -g vercel` e `vercel`). A Vercel detecta o Next.js e faz o build sozinha; o [`vercel.json`](vercel.json) define os cabeçalhos de segurança e cache, a região e o cron.

Depois do primeiro deploy, adicione o domínio gerado em **Firebase Console → Authentication → Settings → Authorized domains**, caso contrário o login não funciona em produção.

## Decisões de projeto

- **Next.js como casca.** O Next entrega a página estática (`app/shell.html`) e as funções de `pages/api`; a lógica segue em ES Modules nativos em `public/js`, sem componentes React nem empacotamento. O CSS do Tailwind é compilado antes (`npm run build:css`) e fica versionado.
- **Desempenho cuidado.** Os avisos do Firestore passam por um filtro (`public/js/gate.js`) que ignora dados repetidos e junta rajadas; formatadores de número/data são reaproveitados; as listas usam um único ouvinte de clique; os módulos são pré-carregados em paralelo; e o service worker usa a cópia guardada se a rede demorar mais de 3,5 s.
- **Lógica pura separada.** Tudo que é cálculo vive em `calc.js` e é testável em Node, sem simular um navegador.
- **Tempo real por padrão.** Listeners `onSnapshot` mantêm todas as telas sincronizadas, inclusive entre duas pessoas no Modo Casal.
- **Falha de rede nunca quebra o app.** Cotações, proventos e notícias sempre devolvem um resultado parcial utilizável.
- **Funções serverless só onde precisa.** A B3 e o Banco Central não liberam chamadas diretas do navegador (e as chaves não podem ficar no front), então `pages/api` faz essas pontes; todo o resto é estático.

## Limitações conhecidas

- **Restaurar backup de contas e cartões** perde o vínculo entre contas/faturas pagas e as despesas que elas geraram (os ids mudam): as despesas ficam nas transações, mas "desfazer pagamento" deixa de apagá-las.
- **Fatura só pode ser paga depois de fechar.** Uma compra registrada depois do pagamento num mês já pago não altera a fatura paga — desfaça e pague de novo.
- **Notificações** saem uma vez por dia (limite do cron no plano gratuito da Vercel) e dependem das variáveis de ambiente acima. O navegador embutido de alguns apps (Instagram, WhatsApp) não recebe notificações.
- **Excluir conta no Modo Casal:** se o espaço tem mais de uma pessoa, ele continua com a outra (os dados compartilhados não são apagados); só os seus dados pessoais e a sua conta saem.
- **Modo Casal:** só o dono aprova novos membros, e membros não podem ser removidos pela interface (a lista só cresce). O código sozinho não dá acesso, mas ainda vale compartilhá-lo só com quem você confia.
- **Nome do projeto Firebase:** o ID do projeto (`ecofy-c332d`) é de antes do rebrand e não pode ser renomeado; só o nome de exibição muda (Console do Firebase → Configurações do projeto). Usuários e dados ficam nele.
- **Histórico de aportes:** posições criadas antes do campo `purchases` aparecem como uma única compra, na data da última compra. Editar preço ou data, ou diminuir a quantidade, resume o histórico em uma compra única; aumentar a quantidade mantém as compras e registra a diferença como nova compra. Depois de editar, o aviso tem **Desfazer**.
- **Cotações e notícias** dependem de APIs gratuitas de terceiros, sujeitas a limites de uso e indisponibilidade.
- **Proventos** vêm da API pública (não documentada) da B3 por meio de uma função serverless; o formato pode mudar sem aviso. O cálculo usa o histórico de aportes (`purchases`) para saber as cotas na data-com — para posições antigas sem histórico, vale a data da última compra.
- **Excluir um ativo** apaga também as compras e vendas dele do histórico (os proventos lançados continuam). Para encerrar uma posição mantendo o histórico, registre a venda.
- **Carteira × Mercado** é uma simulação: usa o preço atual da carteira, não considera proventos nos índices (o Ibovespa e o IFIX já reinvestem) e ignora impostos e taxas.
- **Valores estimados:** o JCP é calculado com 15% de IR (alguns investidores são isentos) e a corretora pode creditar o provento em data ligeiramente diferente da divulgada.

## Licença

Distribuído sob a licença ISC. Veja [`LICENSE`](LICENSE).
