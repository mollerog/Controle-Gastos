// Constantes e estado global do app
const MONTH_NAMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const MONTH_SHORT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

const CATEGORIES = {
  income: [
    { name: 'Salário', icon: '💼' },
    { name: 'Freelance', icon: '💻' },
    { name: 'Investimentos', icon: '📈' },
    { name: 'Presente', icon: '🎁' },
    { name: 'Outros', icon: '✨' },
  ],
  expense: [
    { name: 'Alimentação', icon: '🍔' },
    { name: 'Moradia', icon: '🏠' },
    { name: 'Transporte', icon: '🚗' },
    { name: 'Saúde', icon: '❤️' },
    { name: 'Lazer', icon: '🎬' },
    { name: 'Educação', icon: '📚' },
    { name: 'Vestuário', icon: '👗' },
    { name: 'Cartão de Crédito', icon: '💳' },
    { name: 'Acordo de Dívidas', icon: '🤝' },
    { name: 'Contas', icon: '📄' },
    { name: 'Outros', icon: '📦' },
  ]
};

// Paleta de cores exclusiva para gráficos — independente das cores de receita/despesa
const COLORS = ['#64b5f6','#ffb74d','#e040fb','#4db6ac','#f06292','#9575cd','#4dd0e1','#a5d6a7','#ff8a65','#90a4ae','#fff176','#ce93d8'];

let currentType = 'income';
let currentFilter = 'all';
let currentSort = 'date-desc';
let currentSearch = '';
let currentValueType = 'fixed';
let currentDate = new Date();
let transactions = [];
let recurrents = [];
let dismissedBanners = [];
let pagamentos = {}; // { transactionId: true } — despesas marcadas como pagas
let futurasConf = {}; // { transactionId: true } — entradas futuras confirmadas
let customCategories = { income: [], expense: [] }; // categorias personalizadas
let donutChart, barChart, incomeDonutChart;
