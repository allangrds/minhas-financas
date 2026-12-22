# Atalhos do projeto. Rode "make" para ver a lista.
# Desenvolvimento: porta 3081 e banco em data-dev/. Versão final: Docker, porta 3080, banco em data/.

# usa o Node fixado no package.json (Volta), mesmo que o nvm venha antes no seu terminal
export PATH := $(HOME)/.volta/bin:$(PATH)

DEV_PORT := 3081
DEV_DATA := data-dev
PROD_DB  := data/financas.db

.DEFAULT_GOAL := help
.PHONY: down remove-all help install dev dev-reset dev-user test typecheck check db-generate up stop restart status logs user backup ip no-sleep sleep

help: ## Mostra esta lista
	@awk 'BEGIN {FS = ":.*## "} /^##@/ {printf "\n%s\n", substr($$0, 5)} /^[a-z-]+:.*## / {printf "  make %-13s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

##@ Desenvolvimento (enquanto você codifica)
install: ## Instala as dependências
	@node -e 'if (+process.versions.node.split(".")[0] < 26) { console.error("Precisa do Node 26. Rode: nvm install && nvm use"); process.exit(1) }'
	npm install

node_modules:
	@$(MAKE) install

dev: node_modules $(DEV_DATA)/financas.db ## Sobe com recarga automática em http://localhost:3081
	DATA_DIR=$(DEV_DATA) npx next dev -p $(DEV_PORT)

# na primeira vez, copia o banco real (mesmos logins); sem ele, começa vazio
$(DEV_DATA)/financas.db:
	@mkdir -p $(DEV_DATA)
	@if [ -f $(PROD_DB) ]; then cp $(PROD_DB) $@; echo "Banco de desenvolvimento copiado do real."; else echo "Banco vazio: crie um usuário com make dev-user"; fi

dev-reset: ## Apaga o banco de desenvolvimento (o próximo make dev copia o real de novo)
	rm -rf $(DEV_DATA)

dev-user: node_modules ## Cria usuário no banco de desenvolvimento (pergunta nome, usuário e senha)
	DATA_DIR=$(DEV_DATA) npm run -s user:add

test: node_modules ## Roda os testes
	npm test

typecheck: node_modules ## Confere os tipos
	npm run -s typecheck

check: typecheck test ## Tipos + testes (antes de atualizar a versão final)

db-generate: node_modules ## Gera a migração depois de mudar src/db/schema.ts
	npm run db:generate

##@ Versão final (Docker)
up: ## Constrói e sobe em http://localhost:3080 (use também para atualizar)
	docker compose up -d --build

stop: ## Desliga o app
	docker compose stop

restart: ## Reinicia (também libera login bloqueado)
	docker compose restart

status: ## Mostra se está ligado
	docker compose ps

logs: ## Acompanha as mensagens (Ctrl+C para sair)
	docker compose logs -f --tail 50

user: ## Cria usuário ou troca a senha (pergunta nome, usuário e senha)
	docker compose exec app npm run -s user:add

backup: ## Faz uma cópia do banco em data/backups/
	docker compose exec app npm run -s backup

##@ Remover
down: ## Remove o container e a imagem; os dados ficam (volte com make up)
	docker compose down --rmi local

remove-all: ## Remove TUDO: container, imagem, bancos, backups e dependências (pede confirmação)
	@echo "Isso apaga o app instalado, os dados reais (data/), os backups e o banco de desenvolvimento."
	@printf 'Digite APAGAR para continuar: '; read answer; [ "$$answer" = "APAGAR" ] || { echo "Nada foi removido."; exit 1; }
	docker compose down --rmi local --volumes --remove-orphans
	@if [ -f $(PROD_DB) ]; then copy="$(HOME)/financas-ultima-copia-$$(date +%Y%m%d-%H%M%S).db"; cp $(PROD_DB) "$$copy" && echo "Última cópia dos dados: $$copy"; fi
	rm -rf data $(DEV_DATA) node_modules .next next-env.d.ts tsconfig.tsbuildinfo
	@echo "Removido. O código continua nesta pasta. Se você usou make no-sleep, rode: make sleep"

##@ Acesso pela rede
ip: ## Mostra os endereços para acessar de outro computador
	@echo "http://$$(scutil --get LocalHostName).local:3080"
	@ip=$$(ipconfig getifaddr en0); [ -n "$$ip" ] && echo "http://$$ip:3080" || echo "Sem IP no Wi-Fi (en0)."

no-sleep: ## Impede o Mac de dormir na tomada (pede sua senha)
	sudo pmset -c sleep 0

sleep: ## Volta o Mac a dormir após 1 minuto
	sudo pmset -c sleep 1
