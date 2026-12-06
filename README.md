# 💰 Controle de Gastos

Aplicativo mobile de controle financeiro pessoal — HTML, CSS e JavaScript puros, sem build, convertível para APK via Capacitor.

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
- **Exportação**: CSV, PDF e backup JSON (compatível com APK via Capacitor)
- **PIN e Biometria**: proteção de acesso (PIN guardado com hash PBKDF2, nunca em texto puro)

## 🛠️ Tecnologias

- HTML + CSS + JavaScript (vanilla), sem etapa de build
- [Chart.js](https://www.chartjs.org/) 4.4.1 incluído em `www/vendor/` (funciona offline)
- [Capacitor](https://capacitorjs.com/) para conversão em APK Android
- `localStorage` para persistência dos dados

## 📱 Como usar no navegador

Abra o arquivo `www/index.html` diretamente no navegador.

## 🧪 Testes automáticos

Os testes abrem o app num navegador invisível e usam ele de verdade (lançar, exportar, PIN, backup…).
Rode **antes de gerar um APK novo**.

```bash
npm install
npx playwright install chromium   # só na primeira vez
npm test
```

Ficam em `tests/app.test.js`. Ao corrigir um bug, vale acrescentar um teste que o reproduza.

## 📦 Como gerar o APK

Pré-requisitos: [Node.js](https://nodejs.org/) 22+ e [Android Studio](https://developer.android.com/studio).
Testado com Capacitor 9.

```bash
# 1. Criar a pasta do projeto Android (fora deste repositório)
mkdir controle-gastos-app && cd controle-gastos-app
npm init -y

# 2. Instalar o Capacitor e a plataforma Android
npm install @capacitor/core @capacitor/cli @capacitor/android

# 3. Instalar os plugins usados pelo app
npm install @capacitor/preferences @capacitor/filesystem @capacitor/share \
            @capacitor/status-bar @capgo/capacitor-native-biometric

# 4. Copiar a pasta do app
cp -r ../controle-gastos/www ./www

# 5. Inicializar e adicionar o Android
npx cap init "Controle de Gastos" com.mollero.controlegastos --web-dir www
npx cap add android

# 6. Sincronizar e abrir no Android Studio
npx cap sync
npx cap open android
```

No Android Studio: **Build → Generate Signed Bundle / APK**.

Sempre que alterar o app, copie de novo a pasta `www/` e rode `npx cap sync`.

### Plugins e para que servem

| Plugin | Uso no app | Sem ele |
|---|---|---|
| `@capacitor/preferences` | Armazenamento dos dados no APK | Usa `localStorage` |
| `@capacitor/filesystem` + `@capacitor/share` | Exportar CSV / PDF / backup | Exportação não funciona no APK |
| `@capacitor/status-bar` | Evita que a barra de status cubra o app | Barra pode sobrepor o conteúdo |
| `@capgo/capacitor-native-biometric` | Desbloqueio por biometria | Só PIN |

> ⚠️ **Instale o `@capacitor/preferences` desde o primeiro build.** Se o app já tiver dados salvos sem ele
> (em `localStorage`) e o plugin for adicionado depois, o app passa a ler do Preferences, que estará vazio —
> os dados parecem sumir. Faça um **backup JSON** antes e importe depois.

## 📂 Estrutura

```
controle-gastos/
├── www/                     # O app (é esta pasta que vai para o Capacitor)
│   ├── index.html           # Telas e modais
│   ├── css/estilos.css      # Estilos (tema escuro e claro)
│   ├── vendor/              # Bibliotecas externas (Chart.js)
│   └── js/                  # Lógica, carregada nesta ordem:
│       ├── estado.js          # Constantes e estado global
│       ├── armazenamento.js   # Leitura/gravação dos dados, escape de HTML
│       ├── configuracoes.js   # Tema, configurações, exportação e backup
│       ├── formulario.js      # Abas, categorias, formulário, duplicação
│       ├── transacoes.js      # Transações do mês, adicionar e excluir
│       ├── listas.js          # Listas, recorrentes, banners e edição
│       ├── painel.js          # Painel inicial, gráficos, projeção, A Pagar/Receber
│       ├── pin.js             # PIN e biometria
│       └── inicio.js          # Inicialização (sempre por último)
├── tests/                   # Testes automáticos (npm test)
├── package.json             # Só para os testes — o app não precisa de build
├── PENDENCIAS.md
└── README.md
```

Os arquivos JS são scripts comuns (não módulos) e compartilham o escopo global, por isso a
**ordem dos `<script>` no `index.html` importa**. Módulos ES não foram usados porque não
funcionam ao abrir o `index.html` direto do disco (`file://`).

## 🔒 Dados

Todos os dados ficam salvos localmente no dispositivo via `localStorage`. Nenhum dado é enviado para servidores externos. A única requisição externa é a fonte do Google Fonts; sem internet, o app usa uma fonte padrão do sistema.

---

Desenvolvido por [Gabriel Mollero](https://github.com/mollerog) · Mollero PowerTech
