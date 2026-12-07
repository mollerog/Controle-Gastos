# 💰 Controle de Gastos

Aplicativo web (PWA) de controle financeiro pessoal — HTML, CSS e JavaScript puros, sem build,
com login e sincronização pelo Firebase.

## ✨ Funcionalidades

- **Lançamentos**: receitas e despesas (único, fixo, parcelado)
- **A Pagar / A Receber**: visualização de contas pendentes por mês
- **Recorrentes**: gerenciamento de despesas e receitas fixas e parceladas
- **Início**: dashboard com gráficos e resumos
  - Distribuição de receitas e gastos por categoria (pizza)
  - Evolução mensal (linha)
  - Comparativo de meses (barras)
  - Top 3 maiores gastos do mês
- **Busca e filtro** de transações
- **Receitas futuras**: transferência automática para mês seguinte como "atrasada"
- **Exportação**: CSV, PDF e backup JSON
- **Conta com e-mail e senha**: dados sincronizados entre aparelhos (Firebase)
- **PWA**: instalável no celular e no computador, funciona sem internet
- **PIN**: bloqueio local do aparelho (guardado com hash PBKDF2, nunca em texto puro)

## 🛠️ Tecnologias

- HTML + CSS + JavaScript (vanilla), sem etapa de build
- [Firebase](https://firebase.google.com/): Authentication (e-mail/senha), Firestore e Hosting — SDK 13.4.0 em `www/vendor/firebase/`
- [Chart.js](https://www.chartjs.org/) 4.4.1 em `www/vendor/`
- Fontes Fraunces e DM Mono locais em `www/vendor/fontes/` (nenhuma requisição ao Google Fonts)

## 🚀 Primeira configuração do Firebase (uma vez só)

1. No [Console do Firebase](https://console.firebase.google.com/), **crie um projeto** (o Google Analytics é opcional).
2. **Authentication** → Começar → **E-mail/senha** → Ativar.
   Em *Templates*, mude o idioma para **Português** (e-mail de recuperação de senha).
3. **Firestore Database** → Criar banco → modo **produção** → local **`southamerica-east1` (São Paulo)**.
   ⚠️ O local **não pode ser mudado depois**.
4. Configurações do projeto → *Seus apps* → **Adicionar app da Web** (ícone `</>`).
   Copie os valores do `firebaseConfig` para o bloco **`FIREBASE_PRODUCAO`** em `www/js/firebase-config.js`.
   Esses valores não são secretos — quem protege os dados são as regras em `firestore.rules`.
5. Configure a publicação automática (seção "Publicar uma nova versão") ou, no terminal: `npm install`,
   `npx firebase login` e `npm run deploy`.

## 💻 Desenvolvimento

Requer [Node.js](https://nodejs.org/) 24 ou mais novo e Java 21+ (para o emulador do Firestore).

```bash
npm install
npx playwright install chromium   # só na primeira vez (para os testes)
npm run dev                       # abre em http://localhost:5000
```

Em `localhost` o app usa automaticamente os **emuladores locais** (projeto `demo-controle-gastos`):
login e dados de teste ficam só no seu computador e somem ao parar o `npm run dev`.
O Firebase real só é usado no endereço publicado.

> ⚠️ Não dá mais para abrir o `index.html` direto (dois cliques): o login exige um servidor.
> Use sempre `npm run dev`.

## 🧪 Testes automáticos

```bash
npm test
```

Sobe os emuladores e roda:
- `tests/regras.test.js` — **regras de segurança**: um usuário não consegue ler nem gravar dados de outro.
- `tests/app.test.js` — o app de verdade num navegador invisível: cadastro, login, sincronização entre
  aparelhos, uso offline, lançamentos, projeção, PIN, backup…

`npm run deploy` **roda os testes antes** e se recusa a publicar se algum falhar ou se a
configuração ainda for a de teste (`demo-`).

## 📦 Publicar uma nova versão

**Automático (GitHub Actions):** todo push roda os testes; no branch `main`, se passarem, o site e as
regras são publicados no Firebase (`.github/workflows/publicar.yml`). Acompanhe em **Actions** no GitHub.

Configuração única, pelo navegador:
1. Firebase → ⚙️ Configurações do projeto → **Contas de serviço** → **Gerar nova chave privada** (baixa um `.json`).
2. GitHub → repositório → **Settings → Secrets and variables → Actions → New repository secret**:
   nome `FIREBASE_SERVICE_ACCOUNT`, valor = conteúdo inteiro do `.json`.
3. Apague o `.json` do seu aparelho. **Nunca** coloque esse arquivo no repositório ou em mensagens.

**Manual (terminal):** `npm run deploy`.

Os usuários recebem a versão nova ao abrir o app com internet (o service worker busca sempre a versão
mais recente e usa a guardada só quando está offline).

Ao **criar ou remover arquivos** em `www/`, atualize a lista `ARQUIVOS` em `www/sw.js`
(o teste "service worker" avisa se esquecer).

## 🗄️ Como os dados ficam no Firestore

```
usuarios/{uid}/meses/{AAAA-MM}   { txs: "<JSON das transações do mês>" }
usuarios/{uid}/dados/{chave}     { valor: "<JSON>" }   ← recorrentes, categorias, pagamentos…
```

- Transações separadas **por mês**: cada documento fica bem abaixo do limite de 1 MB, e cada alteração envia
  só o mês modificado — importante para a cota gratuita (20 mil gravações e 50 mil leituras por dia, somando todos os usuários).
- Ao abrir o app, ele lê 1 documento por mês com dados + até 5 de configuração.
- Tema e PIN ficam só no aparelho (não sincronizam).
- **Conflito**: se a mesma conta editar o mesmo mês em dois aparelhos sem internet, vale a última gravação.

## 📂 Estrutura

```
controle-gastos/
├── www/                      # O app (é esta pasta que vai para o Firebase Hosting)
│   ├── index.html            # Telas e modais
│   ├── sw.js                 # Service worker (funcionamento offline)
│   ├── manifest.webmanifest  # Dados do PWA (nome, ícones, cores)
│   ├── icones/               # Ícones do app
│   ├── css/estilos.css
│   ├── vendor/               # Bibliotecas de terceiros (Firebase, Chart.js, fontes)
│   └── js/                   # Lógica, carregada nesta ordem:
│       ├── firebase-config.js # Configuração do projeto Firebase
│       ├── estado.js          # Constantes, chaves de armazenamento (KEYS) e estado global
│       ├── armazenamento.js   # Leitura/gravação (nuvem ou aparelho), escape de HTML
│       ├── configuracoes.js   # Tema, configurações, exportação e backup
│       ├── formulario.js      # Abas, categorias, formulário, duplicação
│       ├── transacoes.js      # Transações do mês, adicionar e excluir
│       ├── listas.js          # Listas, recorrentes, banners e edição
│       ├── painel.js          # Painel inicial, gráficos, projeção, A Pagar/Receber
│       ├── pin.js             # PIN
│       ├── conta.js           # Tela de login, conta e indicador de sincronização
│       ├── inicio.js          # Inicialização (espera o login)
│       └── nuvem.mjs          # Módulo Firebase: login e sincronização (window.Nuvem)
├── firestore.rules           # Regras de segurança do banco
├── firebase.json             # Hosting, regras e emuladores
├── tests/                    # Testes automáticos (npm test)
├── scripts/                  # Verificação antes de publicar
├── PENDENCIAS.md
└── README.md
```

Os arquivos `js/*.js` são scripts comuns que compartilham o escopo global, por isso a **ordem dos
`<script>` no `index.html` importa**. Só `nuvem.mjs` é módulo (o SDK do Firebase exige).

## 🔒 Dados e privacidade

- Os dados de cada usuário ficam no Firestore, acessíveis **somente** pela própria conta (ver `firestore.rules`).
- Uma cópia fica no aparelho para funcionar offline. Ao **Sair**, o PIN e a cópia de segurança local são apagados, mas o cache do Firestore fica no navegador (apagá-lo travava o login quando havia outra janela do app aberta). Outra conta que entrar no mesmo aparelho não vê esses dados no app; para remover de vez, limpe os dados do site no navegador.
- O app não usa analytics nem faz requisições a outros sites.

---

Desenvolvido por [Gabriel Mollero](https://github.com/mollerog) · Mollero PowerTech
