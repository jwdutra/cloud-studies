#!/usr/bin/env bash

# CLOUD STUDIES - sobe o Terraform em container
# Uso: ./start-terraform.sh [start|stop|status|init|plan|apply|destroy|...]

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_DIR="$ROOT/TERRAFORM"
COMPOSE_FILE="$COMPOSE_DIR/docker-compose.yml"
CONTAINER="cloud-studies-terraform"
ACTION="${1:-start}"

usage() {
  cat <<EOF
Uso: $(basename "$0") [start|stop|status|comando...]

Sobe o Terraform em container. A pasta TERRAFORM fica montada em /workspace.
Os arquivos .tf dessa pasta são o código que o apply executa no Floci.

  start                 Sobe o container
  stop                  Para o container
  status                Mostra se o container está no ar
  init|plan|apply|...   Encaminha o comando ao Terraform do container

O Floci AWS precisa estar em http://localhost:4566.
Dentro do container o endpoint é http://host.docker.internal:4566.
EOF
}

compose() {
  docker compose -f "$COMPOSE_FILE" --project-directory "$COMPOSE_DIR" "$@"
}

container_running() {
  [[ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || true)" == "true" ]]
}

require_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    echo "Docker não está no PATH." >&2
    exit 1
  fi
  if ! docker info >/dev/null 2>&1; then
    echo "O Docker não está em execução." >&2
    exit 1
  fi
}

floci_ready() {
  curl -fsS -o /dev/null --max-time 2 http://localhost:4566/_floci/health
}

start_container() {
  require_docker
  mkdir -p "$COMPOSE_DIR"
  if ! floci_ready; then
    echo "O Floci AWS não respondeu em http://localhost:4566. Suba com ./start-aws.sh start." >&2
    exit 1
  fi
  compose up -d
  echo "Terraform no ar. Código e state ficam em TERRAFORM."
  echo "Inclua os .tf nessa pasta e rode: $(basename "$0") init && $(basename "$0") apply"
}

stop_container() {
  require_docker
  compose down
  echo "Terraform parado. Os arquivos em TERRAFORM permanecem."
}

status_container() {
  require_docker
  if container_running; then
    echo "Terraform em execução ($CONTAINER)."
    compose exec -T terraform terraform version
  else
    echo "Terraform parado."
    exit 1
  fi
}

run_terraform() {
  require_docker
  if ! container_running; then
    start_container
  fi
  if ! floci_ready; then
    echo "O Floci AWS não respondeu em http://localhost:4566. Suba com ./start-aws.sh start." >&2
    exit 1
  fi

  local args=("$@")
  local subcommand="${args[0]}"
  if [[ "$subcommand" == "apply" || "$subcommand" == "destroy" ]]; then
    local has_auto=false
    local arg
    for arg in "${args[@]}"; do
      if [[ "$arg" == "-auto-approve" ]]; then
        has_auto=true
        break
      fi
    done
    if [[ "$has_auto" == false && ! -t 0 ]]; then
      args+=("-auto-approve")
    fi
  fi

  if [[ -t 0 && -t 1 ]]; then
    compose exec terraform terraform "${args[@]}"
  else
    compose exec -T terraform terraform "${args[@]}"
  fi
}

case "$ACTION" in
  -h|--help|help)
    usage
    ;;
  start)
    start_container
    ;;
  stop)
    stop_container
    ;;
  status)
    status_container
    ;;
  *)
    run_terraform "$@"
    ;;
esac
