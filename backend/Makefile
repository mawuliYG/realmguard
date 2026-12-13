.PHONY: run test lint build docker deploy gno-test

run:
	go run ./cmd/api

test:
	MOCK_AI=true go test ./... -v

build:
	CGO_ENABLED=0 go build -o bin/realmguard-api ./cmd/api

docker:
	docker build -t realmguard-api .

deploy:
	fly deploy

gno-test:
	cd gno/report_registry && gno test ./...
