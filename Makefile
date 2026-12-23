# Atalhos do projeto. Rode "make" para ver a lista.
# Desenvolvimento: porta 3081. Versão final: Docker, porta 3080. Os dois usam o mesmo banco, em data/.

# usa o Node fixado no package.json (Volta), mesmo que o nvm venha antes no seu terminal
export PATH := $(HOME)/.volta/bin:$(PATH)

DEV_PORT := 3081
PROD_DB  := data/financas.db

.DEFAULT_GOAL := help
.PHONY: down remove-all help install dev test lint typecheck check db-generate up stop restart status logs user backup ip no-sleep sleep

help: ## Mostra esta lista
	@awk 'BEGIN {FS = ":.*## "} /^##@/ {printf "\n%s\n", substr($$0, 5)} /^[a-z-]+:.*## / {printf "  make %-13s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

##@ Desenvolvimento (enquanto você codifica)
install: ## Instala as dependências
	@node -e 'if (+process.versions.node.split(".")[0] < 26) { console.error("Precisa do Node 26. Rode: nvm install && nvm use"); process.exit(1) }'
	npm install

node_modules:
	@$(MAKE) install

dev: node_modules ## Sobe com recarga automática em http://localhost:3081 (mesmo banco do Docker: data/)
	DATA_DIR=data npx next dev -p $(DEV_PORT)

test: node_modules ## Roda os testes
	npm test

lint: node_modules ## Confere o estilo e as regras do código
	npm run -s lint

typecheck: node_modules ## Confere os tipos
	npm run -s typecheck

check: lint typecheck test ## Lint + tipos + testes (antes de atualizar a versão final)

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
	rm -rf data data-dev node_modules .next next-env.d.ts tsconfig.tsbuildinfo
	@echo "Removido. O código continua nesta pasta. Se você usou make no-sleep, rode: make sleep"

##@ Acesso pela rede
ip: ## Mostra os endereços para acessar de outro computador
	@echo "http://$$(scutil --get LocalHostName).local:3080"
	@ip=$$(ipconfig getifaddr en0); [ -n "$$ip" ] && echo "http://$$ip:3080" || echo "Sem IP no Wi-Fi (en0)."

no-sleep: ## Impede o Mac de dormir na tomada (pede sua senha)
	sudo pmset -c sleep 0

sleep: ## Volta o Mac a dormir após 1 minuto
	sudo pmset -c sleep 1
