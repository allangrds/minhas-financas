# Minhas finanças

App de uso de um casal, em casa. Next.js 16 (ver AGENTS.md), SQLite + Drizzle, Node 26. Atalhos: `make`.

## Regra: TDD em toda mudança de código

Vale para funcionalidade, correção e refatoração.

1. **Vermelho:** antes do código, escreva o teste e rode `make test`. Ele precisa falhar pelo motivo esperado.
2. **Verde:** escreva o mínimo para passar.
3. **Refatore** com os testes passando.
4. **Antes de entregar:** `make check` (tipos + testes) sem falhas. Só então `make up`.

- Correção de bug começa com um teste que reproduz o bug.
- Não apague, pule nem afrouxe um teste para ele passar. Se a regra mudou, mude o teste primeiro e diga o porquê.
- Regra de negócio fica em `src/domain/` (funções puras) ou `src/server/ops.ts` (banco em memória), para ser testável. Tela não faz conta.
- Se algo não der para testar automaticamente (ex.: só visual), diga isso ao entregar e como foi conferido (computador e celular, 390px).

## Casos de borda a cobrir (os que se aplicarem)

- **Dinheiro:** vazio, zero, negativo, texto, centavos, valor enorme, divisão com resto (soma das parcelas = total).
- **Datas e meses:** virada de ano, 29/02, dias 29–31, fechamento no dia 1 ou 31, vencimento antes, igual ou depois do fechamento, mês futuro.
- **Listas:** nenhum item, um só, muitos; nome longo, acentos, nomes repetidos com maiúsculas diferentes.
- **Exclusão:** item em uso, item já excluído, efeito em totais, faturas e metas (o guardado nunca fica negativo).
- **Acesso:** sem sessão é recusado; o responsável por um registro é sempre o usuário logado, nunca um valor vindo da tela.
- **Banco:** mudança em `src/db/schema.ts` exige `make db-generate`, e a migração precisa preservar os dados existentes.
