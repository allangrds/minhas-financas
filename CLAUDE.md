# Minhas finanças

App de uso de um casal, em casa. Next.js 16 (ver AGENTS.md), SQLite + Drizzle, Node 26. Atalhos: `make`.

## Regra: TDD em toda mudança de código e de teste

Vale para **criar, alterar e remover** código, e também para **criar, alterar e remover** testes. Vale para funcionalidade, correção e refatoração.

1. **Vermelho:** antes do código, escreva o teste e rode `make test`. Ele precisa falhar pelo motivo esperado.
2. **Verde:** escreva o mínimo para passar.
3. **Refatore** com os testes passando.
4. **Antes de entregar:** `make check` (lint, tipos e testes) sem falhas. Só então `make up`.

- **Remover código:** antes de apagar, confirme com teste que o comportamento removido não é mais exigido (ou troque o teste para o novo comportamento, em vermelho). Depois remova código e teste juntos, com os demais testes verdes.
- **Alterar ou remover teste:** o teste também passa pelo vermelho. Primeiro mude o teste para o comportamento novo e mostre que ele falha pelo motivo certo; só então mude o código.
- Correção de bug começa com um teste que reproduz o bug.
- Não apague, pule nem afrouxe um teste para ele passar. Se a regra mudou, mude o teste primeiro e diga o porquê.

### Pirâmide de testes

Escreva muitos testes na base, poucos no topo:

- **Base (a maioria): testes unitários** de `src/domain/`. São funções puras, rápidas, sem banco nem tela.
- **Meio: testes de integração** de `src/server/` (`ops.ts` e `actions.ts`), com banco SQLite em memória. Cobrem validação, acesso e efeito no banco.
- **Topo (poucos): verificação na tela** (computador e celular, 390px). Hoje é manual; não crie testes de tela ou ponta a ponta sem combinar antes, porque são lentos e frágeis.

Um comportamento deve ser coberto na camada mais baixa que o exprima. Não repita no topo o que o teste unitário já cobre.

- Os casos de borda abaixo entram na camada certa e são obrigatórios quando se aplicam; um teste novo de regra sempre pensa neles antes de escrever o código.
- Regra de negócio fica em `src/domain/` (funções puras) ou `src/server/ops.ts` (banco em memória), para ser testável. Tela não faz conta.
- Se algo não der para testar automaticamente (ex.: só visual), diga isso ao entregar e como foi conferido (computador e celular, 390px).

## Regra: toda mudança de tela confere os guias

Ao criar, alterar, mover ou remover uma tela, um botão, um campo ou uma regra que o usuário vê, verifique se afeta:

- o **tour das telas**, que destaca partes da interface (`src/domain/tour.ts`, `src/components/tour.tsx` e os atributos `data-tour`);
- o **guia de configuração** do primeiro acesso (`src/domain/wizard.ts`, `src/views/wizard.tsx`), que reaproveita os formulários das telas.

Diga na entrega (e no pull request) o que mudou neles, ou por que não precisou. Tela nova: decida se ganha um balão no tour e um passo no guia.

| Passo do guia | Tela |
|---|---|
| limite | Visão geral |
| categorias | Categorias |
| cartões | Cartões |
| renda | Entradas |
| meta | Metas |

O teste `src/domain/tour.test.ts` falha se um alvo do tour sumir do código, mas não percebe um texto que ficou desatualizado.

## Mensagens de commit

Seguem o [Conventional Commits](https://www.conventionalcommits.org/pt-br/) e são conferidas pelo commitlint no CI, em todo pull request.

```
tipo(escopo opcional): descrição

corpo opcional: o que mudou e por quê
```

- **Tipos:** `feat` (funcionalidade), `fix` (correção), `refactor`, `test`, `docs`, `style`, `perf`, `build`, `ci`, `chore`, `revert`.
- Descrição em português, começando com minúscula, sem ponto final; a primeira linha tem até 100 caracteres, e cada linha do corpo também.
- Mudança que quebra compatibilidade: `!` depois do tipo (`feat!:`) e o rodapé `BREAKING CHANGE:`.
- Exemplos: `feat(metas): permitir data alvo`, `fix: não deixar o guardado negativo`.
- Para conferir antes de enviar: `npx commitlint --from origin/main`.

## Casos de borda a cobrir (os que se aplicarem)

- **Dinheiro:** vazio, zero, negativo, texto, centavos, valor enorme, divisão com resto (soma das parcelas = total).
- **Datas e meses:** virada de ano, 29/02, dias 29–31, fechamento no dia 1 ou 31, vencimento antes, igual ou depois do fechamento, mês futuro.
- **Listas:** nenhum item, um só, muitos; nome longo, acentos, nomes repetidos com maiúsculas diferentes.
- **Exclusão:** item em uso, item já excluído, efeito em totais, faturas e metas (o guardado nunca fica negativo).
- **Acesso:** sem sessão é recusado; o responsável por um registro é sempre o usuário logado, nunca um valor vindo da tela.
- **Banco:** mudança em `src/db/schema.ts` exige `make db-generate`, e a migração precisa preservar os dados existentes.
