// Tour das telas: o que é destacado, em que aba e com que texto.
// Cada `target` é um atributo data-tour numa tela; o teste falha se ele sumir.

export type TourStep = {
  route: "/" | "/entradas" | "/saidas" | "/categorias" | "/cartoes" | "/metas";
  target: string; title: string; text: string;
  /** só aparece se a casa tiver o que o balão mostra */
  needs?: "people" | "cards";
};

export const TOUR: TourStep[] = [
  { route: "/", target: "abas", title: "As telas do app", text: "Daqui você vai para as entradas, saídas, categorias, cartões e metas." },
  { route: "/", target: "mes", title: "Mês", text: "Tudo mostra o mês escolhido aqui. Use as setas para ver o passado e o que já está comprometido." },
  { route: "/", target: "pessoa", needs: "people", title: "De quem", text: "Veja as contas da casa toda ou só as de uma pessoa." },
  { route: "/", target: "resumo", title: "Resumo do mês", text: "Quanto entrou, quanto saiu, o que sobrou e quanto ainda cabe no limite." },
  { route: "/entradas", target: "nova-entrada", title: "Lançar entrada", text: "Salário e outras receitas. O que se repete é lançado uma vez só; se o valor mudar, dá para ajustar dali em diante." },
  { route: "/saidas", target: "nova-saida", title: "Lançar saída", text: "Contas e gastos fora do cartão." },
  { route: "/saidas", target: "importar", title: "Importar", text: "Traga várias saídas de um arquivo .json. Dá para desfazer." },
  { route: "/categorias", target: "essenciais", title: "Categorias essenciais", text: "Ligue o que não dá para cortar. A visão geral mostra quanto isso leva do limite." },
  { route: "/cartoes", target: "novo-cartao", title: "Cartões", text: "Cadastre o fechamento e o vencimento para cada parcela cair na fatura certa." },
  { route: "/cartoes", target: "fatura", needs: "cards", title: "Fatura", text: "As compras do cartão escolhido no mês. É aqui que se lança uma compra." },
  { route: "/metas", target: "nova-meta", title: "Metas", text: "Crie uma meta, registre aportes e veja quando ela deve ser atingida." },
  { route: "/metas", target: "ajuda", title: "Ajuda", text: "Para rever este tour ou a configuração inicial, é só abrir este botão." },
];

export const tourSteps = ({ people, cards }: { people: number; cards: number }) =>
  TOUR.filter((s) => !(s.needs === "people" && people < 2) && !(s.needs === "cards" && cards < 1));
