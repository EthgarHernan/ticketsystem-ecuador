POSTGRES_DB ?= tickets_db
POSTGRES_USER ?= tickets_user

.PHONY: dev build deploy logs db seed stop

dev:
	docker compose -f docker-compose.dev.yml up --build

build:
	docker compose build

deploy:
	./deploy.sh

logs:
	docker compose -f docker-compose.dev.yml logs -f

db:
	docker compose -f docker-compose.dev.yml exec postgres psql -U $(POSTGRES_USER) -d $(POSTGRES_DB)

seed:
	docker compose -f docker-compose.dev.yml exec backend npm run prisma:seed

stop:
	docker compose -f docker-compose.dev.yml down
	docker compose down
