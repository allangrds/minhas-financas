# Changelog

Todas as mudanças relevantes deste projeto ficam aqui. O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [0.2.0] - 2026-12-25

### Adicionado

- **Guia de primeiro acesso:** no primeiro login, cada pessoa configura o limite de gastos, as categorias, os cartões, a renda e as metas. Dá para pular.

  ![Guia, passo de renda](docs/screenshots/0.2.0/guia-renda.png)

  ![Guia, resumo final](docs/screenshots/0.2.0/guia-resumo.png)

- **Tour das telas:** depois do guia, balões destacam o que há em cada aba. Abre sozinho uma única vez para cada pessoa.

  ![Tour no computador](docs/screenshots/0.2.0/tour-computador.png)

  <img src="docs/screenshots/0.2.0/tour-celular.png" width="260" alt="Tour no celular">

- **Menu Ajuda** no cabeçalho, para rever o tour ou a configuração.

  ![Menu Ajuda](docs/screenshots/0.2.0/menu-ajuda.png)

- **Licença Apache 2.0**, com um arquivo `NOTICE` que mantém a referência ao projeto e ao autor originais.

### Alterado

- No celular, o nome de quem está logado deixou de aparecer no cabeçalho (o leitor de tela continua lendo).
- Toda mudança de tela passa a conferir o tour e o guia (`CLAUDE.md` e modelo de pull request).
- Nova dependência: `driver.js`, para o tour.

### Ao atualizar

- O banco ganha duas migrações (`0006` e `0007`), aplicadas quando o app abre. Os dados são mantidos.
- O `make up` faz um backup antes. Se for usar o `make dev`, rode `make backup` primeiro.
- Quem já usava o app não vê o guia nem o tour; os dois estão no menu **Ajuda**.

## [0.1.0] - 2026-12-23

Primeira versão marcada, com o que o app já fazia:

- Entradas e saídas por mês, com filtro por pessoa e por categoria.
- Visão do mês e do ano, com limite de gastos por percentual da receita e gastos essenciais.
- Cartões de crédito com compras parceladas e projeção das faturas.
- Metas de economia com aportes, retiradas e previsão.
- Categorias editáveis e importação de saídas em `.json`, com opção de desfazer.
- Login por usuário, backup automático e instalação com Docker.

[0.2.0]: https://github.com/allangrds/financas-pessoais/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/allangrds/financas-pessoais/releases/tag/v0.1.0
