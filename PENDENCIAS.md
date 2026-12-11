# Pendências

## Para colocar no ar (web/PWA com Firebase)

- [x] Criar o projeto no Firebase e seguir "Primeira configuração do Firebase" no README.
- [x] Testar no celular: abrir o endereço, **instalar** (Android: menu → "Instalar app";
      iPhone: Safari → Compartilhar → "Adicionar à Tela de Início"), criar conta, lançar, fechar e reabrir.
- [x] Testar offline no celular: modo avião → abrir o app → lançar → desligar modo avião → conferir em outro aparelho.
- [x] Espaço no topo do app instalado e janelas novas conferidos no celular.
- [x] Testar "Esqueci a senha" com um e-mail real: chega em português e com o nome "Controle de Gastos" (nome público definido via provedor Google).
- [ ] Antes de abrir para clientes: e-mail de recuperação ainda sai de noreply@...firebaseapp.com ("Remetente não verificado" no Outlook) e o texto não é editável neste projeto. Solução: domínio próprio + SMTP próprio (Authentication → Modelos → Configurações do SMTP).

## Migração dos usuários atuais (APK → web)

Caminho já disponível no app: no APK, **Exportar backup completo** → no app web, criar conta →
**Importar backup**. Os dados vão para a nuvem da conta.

- [x] Migração testada com o backup real do APK (255 lançamentos) — exportar do APK funciona e a importação vai inteira para a nuvem.
- [x] Todos os usuários do APK migrados (dez/2026).
- [ ] Ver se vale uma tela de "importar dados do aparelho" mais guiada.

## APK (pausado)

- [ ] Se o APK voltar: verificar se o APK antigo usava `@capacitor/preferences`
      (`npm ls @capacitor/preferences` no projeto Capacitor) antes de qualquer atualização.

## Próximas melhorias planejadas

- [x] Orçamento por categoria com alerta (aviso em 80% e ao passar do limite)
- [ ] Regras de categorização automática por palavra-chave
- [ ] Importar extrato do banco (CSV) sem duplicar lançamentos
- [ ] Guardar valores em centavos (evitar erros de arredondamento)
- [ ] Objetivos / metas de economia
- [ ] Firebase App Check (dificulta uso da API por scripts fora do app)
- [x] Política de privacidade (www/privacidade.html), com link no login e em Configurações → Conta
- [x] Termos de uso (www/termos.html), com aviso de aceite ao criar conta
- [x] Botão "Excluir minha conta" (Configurações → Zona de perigo): pede a senha, apaga os dados na nuvem e o login
- [ ] Antes de vender para clientes: identificar o controlador na política (nome ou CNPJ) e revisar com advogado
