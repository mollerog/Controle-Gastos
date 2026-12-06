# Pendências

## ⚠️ Antes de gerar o próximo APK para os usuários

- [ ] **Verificar se o APK atual foi gerado com `@capacitor/preferences`.**
  Na pasta do projeto Capacitor, rode:
  ```bash
  npm ls @capacitor/preferences
  ```
  - Aparece uma versão → pode gerar o APK novo normalmente (com o plugin).
  - Aparece `(empty)` → gere o APK novo **também sem** o plugin. Adicionar agora faz os
    dados dos usuários parecerem sumir (o app passa a ler do Preferences, que está vazio).
  - Se for adicionar o plugin no futuro, é preciso antes criar uma migração que copie os dados
    do `localStorage` para o Preferences.

- [ ] Rodar `npm test` (ver README) — tudo deve passar.
- [ ] Instalar a versão nova no próprio celular e conferir se os dados continuam lá antes de distribuir.
- [ ] Testar no celular: criar PIN, desbloquear, biometria.

## Próximas melhorias planejadas

- [ ] Orçamento por categoria com alerta (ex.: aviso ao atingir 80%)
- [ ] Regras de categorização automática por palavra-chave
- [ ] Importar extrato do banco (CSV) sem duplicar lançamentos
- [ ] Guardar valores em centavos (evitar erros de arredondamento)
- [ ] Objetivos / metas de economia
