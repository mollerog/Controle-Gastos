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
- **PIN e Biometria**: proteção de acesso

## 🛠️ Tecnologias

- HTML + CSS + JavaScript (vanilla) — arquivo único
- [Chart.js](https://www.chartjs.org/) via CDN
- [Capacitor](https://capacitorjs.com/) para conversão em APK Android
- `localStorage` para persistência dos dados

## 📱 Como usar no navegador

Abra o arquivo `controle-gastos.html` diretamente no navegador.

## 📦 Como gerar o APK

Consulte o guia `guia_capacitor.pdf` incluso no projeto (ou veja a seção abaixo).

### Passos resumidos

```bash
# 1. Criar projeto Capacitor
npm init @capacitor/app
# Mova controle-gastos.html para a pasta www/ como index.html

# 2. Adicionar plataforma Android
npx cap add android

# 3. Instalar plugins necessários
npm install @capacitor/filesystem @capacitor/share

# 4. Sincronizar e abrir no Android Studio
npx cap sync
npx cap open android
```

> No Android Studio: **Build → Generate Signed Bundle / APK**

## 📂 Estrutura

```
controle-gastos/
├── controle-gastos.html   # App completo (único arquivo)
└── README.md
```

## 🔒 Dados

Todos os dados ficam salvos localmente no dispositivo via `localStorage`. Nenhum dado é enviado para servidores externos.

---

Desenvolvido por [Gabriel Mollero](https://github.com/gabrielmollero) · Mollero PowerTech
