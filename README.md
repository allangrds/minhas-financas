# Minhas finanças

App de finanças pessoais para um casal, feito para rodar em casa. Ele roda em um só Mac e é usado por qualquer navegador da rede doméstica. Todos os dados ficam em um único arquivo SQLite nesse Mac (`data/financas.db`), então nada vai para a nuvem.

![Visão geral](docs/screenshots/overview.png)

> As capturas de tela deste README usam dados fictícios.

## Sumário

- [Funcionalidades](#funcionalidades)
- [Capturas de tela](#capturas-de-tela)
- [Tecnologias](#tecnologias)
- [Instalação](#instalação)
  - [Requisitos](#requisitos)
  - [Passo a passo](#passo-a-passo)
  - [Criar usuários](#criar-usuários)
- [Desenvolvimento](#desenvolvimento)
  - [Desenvolvimento e produção](#desenvolvimento-e-produção)
  - [Comandos](#comandos)
  - [Estrutura do projeto](#estrutura-do-projeto)
  - [Banco de dados e migrações](#banco-de-dados-e-migrações)
- [Contribuir](#contribuir)
- [Produção: deixar sempre no ar](#produção-deixar-sempre-no-ar)
  - [Comandos do dia a dia](#comandos-do-dia-a-dia)
- [Acesso por outro aparelho da rede](#acesso-por-outro-aparelho-da-rede)
- [Segurança](#segurança)
- [Backups](#backups)
- [Importar saídas (.json)](#importar-saídas-json)
- [Remover o app](#remover-o-app)
- [Versões](#versões)
- [Licença](#licença)

## Funcionalidades

- **Entradas e saídas** por mês, com filtro por pessoa (todos ou um dos dois usuários) e por categoria.
- **Contas recorrentes**: cadastre o aluguel ou o salário uma vez, para todo mês ou por um número de meses. Um reajuste vale do mês escolhido em diante, sem mudar o passado; também dá para ajustar ou excluir um mês só.
- **Visão do mês**: o que sobrou, o que entrou e saiu, e quanto ainda cabe no limite de gastos (um percentual da receita, que você escolhe).
- **Limite por mês**: alterar o percentual no mês atual vale dali para a frente; alterar em um mês passado vale só para aquele mês.
- **Gastos essenciais**: marque categorias como moradia, mercado e saúde como essenciais para ver quanto elas levam do limite. A barra mostra essenciais, resto, o que sobra e, em vermelho, o que passou do limite.
- **Cartões de crédito** com dia de fechamento e de vencimento. Compras podem ser parceladas e cada parcela cai na fatura certa. Um gráfico de 12 meses compara as próximas faturas com a receita e o limite.
- **Metas de economia** com aportes e retiradas, previsão de quando a meta é atingida e data-alvo opcional. O valor guardado nunca fica negativo.
- **Categorias** de entrada e de saída (renomear, adicionar, excluir).
- **Importar saídas** de um arquivo `.json`, com opção de desfazer.
- **Guia de primeiro acesso**: no primeiro login, cada pessoa configura o limite, as categorias, os cartões, a renda e as metas. Dá para pular e rever depois em **Ajuda**.
- **Tour das telas**: depois do guia, balões destacam o que há em cada aba. Ele abre sozinho só uma vez. Também dá para rever em **Ajuda**.
- **Dois usuários**, cada um com o seu login. O responsável por um registro é sempre o usuário logado.
- **Backups automáticos** do banco a cada inicialização.
- Funciona no computador e no celular (layout testado com 390 px de largura).

## Capturas de tela

| Entradas | Saídas |
|---|---|
| ![Entradas](docs/screenshots/income.png) | ![Saídas](docs/screenshots/expenses.png) |

| Cartões de crédito | Metas |
|---|---|
| ![Cartões](docs/screenshots/cards.png) | ![Metas](docs/screenshots/goals.png) |

| Categorias | Celular |
|---|---|
| ![Categorias](docs/screenshots/categories.png) | <img src="docs/screenshots/overview-mobile.png" width="240" alt="Visão geral no celular"> <img src="docs/screenshots/goals-mobile.png" width="240" alt="Metas no celular"> |

## Tecnologias

Node 26, Next.js 16 (App Router), React 19, SQLite (`better-sqlite3`) com Drizzle ORM, Tailwind CSS 4, Zod e Vitest. A versão final roda em Docker.

## Instalação

### Requisitos

- **macOS** (os atalhos de rede e de suspensão do Makefile usam comandos do Mac).
- **Node 26**. O projeto fixa a versão no `package.json` (Volta); com nvm, rode `nvm install && nvm use`.
- **Docker Desktop**, só para a versão final (`make up`).
- **make** (já vem com as ferramentas de linha de comando do Mac).

### Passo a passo

Todos os comandos rodam na pasta do projeto. `make` sem argumentos lista todos os atalhos.

```bash
git clone git@github.com:allangrds/minhas-financas.git
cd minhas-financas

make install   # instala as dependências (só na primeira vez)
make dev       # http://localhost:3081, recarrega ao salvar; Ctrl+C para parar
```

Para usar no dia a dia, com o app sempre no ar:

```bash
make up        # constrói a imagem e sobe em http://localhost:3080
```

### Criar usuários

O app não vem com contas. Cada pessoa cria a sua com o app rodando:

```bash
make user
```

Ele pergunta o **nome** (como aparece no app), o **usuário** (para entrar) e a **senha** (mínimo de 8 caracteres, oculta ao digitar). Para trocar a senha ou o nome, rode de novo com o mesmo usuário. As senhas não ficam em arquivo nenhum, só o hash no banco.

> O `make user` usa o container Docker, então rode `make up` antes.

## Desenvolvimento

### Desenvolvimento e produção

| | Desenvolvimento | Produção |
|---|---|---|
| Para quê | escrever código e ver a mudança na hora | uso no dia a dia |
| Comando | `make dev` | `make up` |
| Endereço | http://localhost:3081 | http://localhost:3080 |
| Banco | `data/` (dados reais, o mesmo da produção) | `data/` (dados reais) |
| Precisa de | Node 26 | Docker Desktop aberto |

Os dois usam o mesmo banco (`data/`): os mesmos logins valem e o que você lança em um aparece no outro. Podem rodar ao mesmo tempo. **Cuidado:** o `make dev` mexe nos dados reais.

Mudanças no código só chegam à produção com `make up`. O `docker compose up` sozinho reaproveita a imagem antiga; o `make up` usa `--build`.

### Comandos

| Comando | O que faz |
|---|---|
| `make dev` | sobe em modo de desenvolvimento, com recarga automática |
| `make test` | roda os testes |
| `make lint` | confere as regras do código (ESLint com tipos estritos, acessibilidade, Drizzle e Vitest; só TypeScript) |
| `make typecheck` | confere os tipos |
| `make check` | lint + tipos + testes (rode antes de `make up`) |
| `make db-generate` | gera a migração depois de mudar `src/db/schema.ts` |
| `make up` | constrói e sobe a versão final (também atualiza) |

### Estrutura do projeto

```
src/
  app/          páginas e rotas do Next.js
  views/        telas (Visão geral, Cartões, Metas, ...)
  components/   componentes de interface
  domain/       regras de negócio: funções puras, sem banco nem tela
  server/       ops.ts (operações com validação no banco) e actions.ts (ações do Next)
  db/           schema do Drizzle e abertura do banco
drizzle/        migrações SQL
scripts/        criação de usuário e backup
docs/           capturas de tela do README
```

Regra de ouro: **conta e regra de negócio ficam em `src/domain/` ou em `src/server/ops.ts`**, para serem testáveis. A tela só mostra.

### Banco de dados e migrações

Mudou `src/db/schema.ts`? Rode `make db-generate` e confira o SQL gerado em `drizzle/`. A migração precisa preservar os dados existentes. Ela roda sozinha quando o app abre o banco.

## Contribuir

Contribuições são bem-vindas. Para sugerir uma ideia ou reportar um bug, [abra uma issue](https://github.com/allangrds/minhas-financas/issues/new/choose). Para código, o fluxo é:

1. Crie uma branch a partir da `main` (ou um fork).
2. **Escreva o teste antes do código (TDD).** Vale para funcionalidade, correção e refatoração:
   1. **Vermelho:** escreva o teste e rode `make test`. Ele precisa falhar pelo motivo esperado.
   2. **Verde:** escreva o mínimo de código para passar.
   3. **Refatore** com os testes passando.
3. Correção de bug começa com um teste que reproduz o bug.
4. Não apague, pule nem afrouxe um teste para ele passar. Se a regra mudou, mude o teste primeiro e explique o porquê.
5. Cubra os casos de borda que se aplicarem: dinheiro (zero, negativo, centavos, divisão com resto), datas (virada de ano, 29/02, dias 29–31), listas (vazia, um item, muitos, nomes com acento e maiúsculas), exclusão (item em uso), acesso (sem sessão é recusado) e banco (migração preserva dados).
6. Rode `make check` e confirme que passa sem falhas. O CI roda typecheck, build, lint e testes em todo pull request.
7. Se algo só puder ser conferido visualmente, confira no computador e no celular (390 px) e diga isso na descrição.
8. Escreva os commits no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat: ...`, `fix: ...`); o CI confere com o commitlint.
9. Abra o pull request explicando o que mudou e por quê.

As regras completas estão em `CLAUDE.md`. Como este projeto usa o Next.js 16, que tem mudanças em relação às versões anteriores, consulte `AGENTS.md` e a documentação em `node_modules/next/dist/docs/` antes de mexer em rotas e convenções.

## Produção: deixar sempre no ar

Configuração feita uma vez.

**1. Suba o app.** Abra o Docker Desktop e rode:

```bash
make up
make user   # uma vez para cada pessoa
```

Pode fechar o Terminal. O app volta sozinho sempre que o Docker iniciar. Para publicar uma mudança de código, rode `make check` e depois `make up` de novo.

**2. Abra o Docker ao entrar no Mac.** Docker Desktop → Settings → General → ative **Start Docker Desktop when you sign in to your computer**.

**3. Impeça o Mac de dormir** (por padrão ele dorme após 1 minuto e o acesso cai). Com o Mac na tomada:

```bash
make no-sleep   # pede a senha do Mac
```

Isso vale só na tomada; a tela continua apagando. Para desfazer: `make sleep`.

**Limites que continuam valendo**

- Fechar a tampa do notebook faz o Mac dormir (a não ser que haja um monitor externo).
- Depois de reiniciar, é preciso **entrar na sua conta** (o disco é criptografado). O app só volta depois disso.

### Comandos do dia a dia

Abra **http://localhost:3080** e entre.

| Para | Comando |
|---|---|
| Ver se está rodando | `make status` (deve mostrar `Up`) |
| Ver mensagens de erro | `make logs` |
| Desligar | `make stop` |
| Ligar de novo ou atualizar | `make up` |
| Reiniciar | `make restart` |
| Ver os endereços de rede | `make ip` |

No Docker Desktop ele aparece em **Containers** como `financas-pessoais`.

## Acesso por outro aparelho da rede

**Passo 1 – Mesma rede.** O outro aparelho precisa estar no mesmo Wi-Fi (ou cabo) e no mesmo roteador. Rede de **convidados** não funciona, porque isola os aparelhos.

**Passo 2 – No outro aparelho**, abra o navegador e acesse:

```
http://<nome-do-seu-mac>.local:3080
```

O `make ip` mostra o endereço exato. Use `http://`, não `https`. Se aparecer a tela de login, vá para o passo 6.

**Passo 3 – Se não abrir, use o IP do Mac.** No Mac:

```bash
make ip
```

Vai aparecer algo como `192.168.1.20`. No outro aparelho, abra `http://` + esse número + `:3080`. O IP pode mudar, veja o passo 5. Se nada aparecer, olhe em Ajustes do Sistema → Wi-Fi → Detalhes → Endereço IP.

**Passo 4 – Se ainda não abrir, libere no firewall do Mac.** Ajustes do Sistema → Rede → Firewall → Opções:

- desligue **Bloquear todas as conexões de entrada**;
- se o **Docker** estiver na lista, deixe em **Permitir conexões de entrada** (e clique em **Permitir** se o Mac perguntar).

Para testar a partir do Windows, rode no PowerShell: `Test-NetConnection <ip-do-mac> -Port 3080`. `TcpTestSucceeded : True` significa que a rede está ok.

**Passo 5 – Fixe o IP (recomendado se usar o número).** O roteador pode trocar o IP do Mac. Na página de administração do roteador, procure **DHCP → reserva de endereço** e reserve o IP atual para o Mac (o nome da opção varia). No Mac, em Wi-Fi → Detalhes, deixe "Endereço Wi-Fi privado" como **Fixo** ou desligado, senão a reserva não segura.

**Passo 6 – Entre e salve nos favoritos.** Cada pessoa entra com o próprio usuário e senha (criados com `make user`) e salva a página. No celular (mesmo Wi-Fi) o endereço é o mesmo; use "Adicionar à Tela de Início".

## Segurança

- A conexão é **HTTP puro, sem criptografia**. Para uma rede doméstica tudo bem. **Não abra a porta 3080 do roteador** para a internet.
- Enquanto o app roda, qualquer pessoa na mesma rede do Mac (inclusive um Wi-Fi público, se você levar o notebook) vê a tela de login. Fora de casa, desligue com `make stop`.
- Depois de 5 senhas erradas, o usuário fica bloqueado por 15 minutos. Para liberar antes: `make restart`.
- Para acessar de fora de casa no futuro, use uma VPN como o Tailscale em vez de abrir portas.

## Backups

Toda vez que o app inicia, uma cópia do banco vai para `data/backups/` (as 30 mais recentes são mantidas). Para fazer uma agora:

```bash
make backup
```

Essas cópias ficam no mesmo disco, então de vez em quando copie a pasta `data` para a nuvem ou para um HD externo.

Para restaurar uma cópia (troque o nome do arquivo):

```bash
make stop
cp data/backups/financas-AAAA-MM-DD....db data/financas.db
make up
```

## Importar saídas (.json)

Abra a aba **Saídas** e use **Importar arquivo**. O formato esperado do arquivo está descrito nessa tela ("Formato do arquivo"). Uma importação pode ser desfeita.

## Remover o app

| Quero | Comando | Dados |
|---|---|---|
| Só desligar | `make stop` | mantidos |
| Tirar o app do Docker | `make down` | mantidos (volte com `make up`) |
| **Remover tudo** | `make remove-all` | **apagados** |

O `make remove-all` pede para você digitar `APAGAR`. Ele remove o container, a imagem, `data/` (com os backups), `data-dev/`, `node_modules` e os arquivos de build. Antes disso, guarda uma última cópia do banco na sua pasta pessoal (`~/financas-ultima-copia-....db`); apague esse arquivo também se não quiser guardar nada.

Depois, para desfazer os ajustes do Mac:

1. `make sleep` (o Mac volta a dormir);
2. Docker Desktop → Settings → General → desligue a abertura ao entrar, se você só usava para este app;
3. se reservou um IP no roteador, remova a reserva;
4. para apagar o código também, mova a pasta do projeto para a Lixeira.

## Versões

O que mudou em cada versão está no [CHANGELOG](CHANGELOG.md).

## Licença

[Apache 2.0](LICENSE). Você pode clonar, usar e alterar como quiser, inclusive redistribuir. Ao redistribuir o projeto ou uma versão modificada:

- mantenha o arquivo [`NOTICE`](NOTICE), que aponta este repositório e Allan Ramos como o projeto e o autor originais;
- inclua a licença;
- indique nos arquivos alterados que você os modificou.
