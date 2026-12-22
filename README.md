# Minhas finanças

App de finanças do casal. Roda no Mac do Allan e é acessado pelo navegador, na rede de casa.
Os dados ficam em um arquivo no próprio Mac (`data/financas.db`).

## Usuários

O app não vem com contas prontas. Cada pessoa cria a sua, com o app ligado:

```bash
make user
```

Ele pergunta o **nome** (como aparece no app), o **usuário** (para entrar) e a **senha** (mínimo 8 caracteres, não aparece na tela). Para trocar a senha ou o nome, rode de novo com o mesmo usuário. As senhas não ficam anotadas em nenhum arquivo.

## Como subir o projeto

Todos os comandos rodam na pasta do projeto:

```bash
cd ~/Documents/Pessoal/Repositorios/Pessoal/financas-pessoais
make        # lista todos os atalhos
```

| | Desenvolvimento | Versão final |
|---|---|---|
| Para quê | programar e ver a mudança na hora | usar no dia a dia |
| Comando | `make dev` | `make up` |
| Endereço | http://localhost:3081 | http://localhost:3080 |
| Banco | `data-dev/` (cópia de teste) | `data/` (dados reais) |
| Precisa de | Node 26 | Docker Desktop aberto |

As duas podem rodar ao mesmo tempo.

## Desenvolvimento

```bash
make install   # só na primeira vez
make dev       # http://localhost:3081, recarrega sozinho; Ctrl+C para parar
```

Na primeira vez, `make dev` copia o banco real para `data-dev/`, então os mesmos logins funcionam e nada do que você testar muda os dados reais. Para recomeçar com uma cópia nova: `make dev-reset`.

| Comando | O que faz |
|---|---|
| `make check` | confere os tipos e roda os testes |
| `make db-generate` | gera a migração depois de mudar `src/db/schema.ts` |
| `make dev-user` | cria usuário só no banco de desenvolvimento |

Stack: Node 26 (LTS), Next.js 16, SQLite com Drizzle. Se `make install` reclamar da versão do Node, rode `nvm install && nvm use`.

## Versão final: deixar rodando para sempre (uma vez só)

**1. Ligar o app.** Abra o Docker Desktop e rode:

```bash
make up
make user   # uma vez para cada pessoa
```

Pode fechar o Terminal. O app volta sozinho sempre que o Docker abrir. Para publicar uma mudança do código, rode `make check` e depois `make up` de novo.

**2. Abrir o Docker junto com o Mac**

Docker Desktop → Settings (engrenagem) → General → marque **Start Docker Desktop when you sign in to your computer**.

**3. Impedir que o Mac durma** (hoje ele dorme após 1 minuto, e aí ela perde o acesso). Com o Mac na tomada:

```bash
make no-sleep   # pede a senha do Mac
```

Isso vale só na tomada; a tela continua apagando sozinha. Para desfazer: `make sleep`.

**Limites que continuam valendo**

- Fechar a tampa do notebook faz ele dormir (a menos que esteja ligado a um monitor externo).
- Depois de reiniciar o Mac, é preciso **entrar na sua conta** (o disco é criptografado). O app só volta depois disso.

## Ver e acessar (no seu Mac)

Abra **http://localhost:3080** e entre com o seu usuário.

| Para | Comando |
|---|---|
| Ver se está ligado | `make status` (deve mostrar `Up`) |
| Ver mensagens de erro | `make logs` |
| Desligar | `make stop` |
| Ligar de novo ou atualizar | `make up` |
| Reiniciar | `make restart` |
| Ver os endereços de rede | `make ip` |

No Docker Desktop ele aparece em **Containers** como `financas-pessoais`.

## Como a sua esposa acessa pelo computador dela

**Passo 1 – Os dois na mesma rede.** O computador dela precisa estar no mesmo Wi-Fi (ou cabo) do mesmo roteador. Rede de **visitantes** não serve, porque ela isola os aparelhos.

**Passo 2 – No computador dela**, abra o Chrome, Edge ou Safari e digite:

```
http://MacBook-Pro-de-Allan.local:3080
```

Digite o `http://` (não é `https`). Entrou a tela de login? Pule para o passo 6.

**Passo 3 – Se não abrir, descubra o IP do seu Mac.** No **seu** Mac:

```bash
make ip
```

Aparece algo como `192.168.15.3` (é o IP de hoje; ele já mudou uma vez, então vale fazer o passo 5). Se não aparecer nada, veja em Ajustes do Sistema → Wi-Fi → Detalhes da sua rede → Endereço IP.

No computador dela, digite `http://` + esse número + `:3080`, por exemplo:

```
http://192.168.15.3:3080
```

**Passo 4 – Se ainda não abrir, libere o firewall do Mac** (o seu está ligado). Ajustes do Sistema → Rede → Firewall → Opções:

- desmarque **Bloquear todas as conexões recebidas**;
- se aparecer **Docker** na lista, deixe como **Permitir conexões recebidas** (se o Mac perguntar sobre o Docker, clique em **Permitir**).

Para testar de um Windows: abra o PowerShell e rode `Test-NetConnection 192.168.15.3 -Port 3080`. `TcpTestSucceeded : True` significa que a rede está certa.

**Passo 5 – Fixar o IP (recomendado se você usar o número).** O roteador pode trocar o IP do Mac. Abra `http://192.168.15.1` (seu roteador), procure **DHCP → reserva de endereço** e reserve o IP atual para o Mac. O nome da opção varia conforme o roteador. No Mac, em Wi-Fi → Detalhes, deixe o "Endereço Wi-Fi privado" como **Fixo** ou desligado, senão a reserva não vale.

**Passo 6 – Entrar e salvar.** Ela entra com o usuário e a senha dela (criados com `make user`), e salva a página nos favoritos. No celular (mesmo Wi-Fi) o endereço é o mesmo; dá para usar "Adicionar à tela de início".

## Segurança

- A conexão é **HTTP, sem criptografia**: serve para a rede de casa. **Não abra a porta 3080 no roteador** para a internet.
- Enquanto o app estiver ligado, quem estiver na mesma rede do Mac (inclusive num Wi-Fi público, se você levar o notebook) vê a tela de login. Fora de casa, pare com `make stop`.
- Após 5 senhas erradas o usuário fica bloqueado por 15 minutos. Para liberar antes: `make restart`.
- Para acessar de fora de casa no futuro, use uma VPN como o Tailscale, não abra portas.

## Backup

Cada vez que o app inicia, uma cópia do banco vai para `data/backups/` (ficam as 30 mais recentes). Para fazer uma agora:

```bash
make backup
```

Essas cópias ficam no mesmo disco: de vez em quando, copie a pasta `data` para o Google Drive ou um HD externo.

Para voltar uma cópia (troque o nome do arquivo):

```bash
make stop
cp data/backups/financas-AAAA-MM-DD....db data/financas.db
make up
```

## Como remover

| Quero | Comando | Dados |
|---|---|---|
| Só desligar | `make stop` | ficam |
| Tirar o app do Docker | `make down` | ficam (volte com `make up`) |
| Apagar o banco de desenvolvimento | `make dev-reset` | os reais ficam |
| **Remover tudo** | `make remove-all` | **apagados** |

`make remove-all` pede para você digitar `APAGAR`. Ele remove o container, a imagem, `data/` (com os backups), `data-dev/`, `node_modules` e os arquivos de build. Antes, salva uma última cópia do banco na sua pasta pessoal (`~/financas-ultima-copia-....db`); apague esse arquivo também se não quiser guardar nada.

Depois, para desfazer os ajustes do Mac:

1. `make sleep` (volta o Mac a dormir);
2. Docker Desktop → Settings → General → desmarque a abertura automática, se você só a usava para este app;
3. se fez a reserva de IP no roteador, remova-a;
4. para apagar também o código, mova a pasta do projeto para o Lixo.

## Importar gastos (.json)

Na aba **Saídas**. O formato está descrito na própria tela ("Formato do arquivo").
