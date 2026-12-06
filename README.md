# 💰 Controle de Gastos

Aplicativo mobile de controle financeiro pessoal — desenvolvido como um único arquivo HTML, convertível para APK via Capacitor.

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

- HTML + CSS + JavaScript (vanilla) — arquivo único
- [Chart.js](https://www.chartjs.org/) 4.4.1 embutido no HTML (funciona offline)
- [Capacitor](https://capacitorjs.com/) para conversão em APK Android
- `localStorage` para persistência dos dados

## 📱 Como usar no navegador

Abra o arquivo `controle-gastos.html` diretamente no navegador.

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

# 4. Copiar o app como index.html
mkdir www
cp ../controle-gastos/controle-gastos.html www/index.html

# 5. Inicializar e adicionar o Android
npx cap init "Controle de Gastos" com.mollero.controlegastos --web-dir www
npx cap add android

# 6. Sincronizar e abrir no Android Studio
npx cap sync
npx cap open android
```

No Android Studio: **Build → Generate Signed Bundle / APK**.

Sempre que alterar o `controle-gastos.html`, copie de novo para `www/index.html` e rode `npx cap sync`.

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
├── controle-gastos.html   # App completo (único arquivo, sem dependências externas)
├── README.md
└── .gitignore
```

## 🔒 Dados

Todos os dados ficam salvos localmente no dispositivo via `localStorage`. Nenhum dado é enviado para servidores externos. A única requisição externa é a fonte do Google Fonts; sem internet, o app usa uma fonte padrão do sistema.

---

Desenvolvido por [Gabriel Mollero](https://github.com/gabrielmollero) · Mollero PowerTech
