#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

usage() {
  cat <<EOF
Uso: $(basename "$0") start|stop aws|azure|gcp|oci|all [opções do floci]

Sem argumentos, abre o menu para iniciar ou parar os serviços.

Exemplos:
  $(basename "$0") start aws
  $(basename "$0") stop gcp
  $(basename "$0") start all
  $(basename "$0") stop all
EOF
}

script_for() {
  case "$1" in
    aws|awd) echo "$ROOT/start-aws.sh" ;;
    azure|az) echo "$ROOT/start-azure.sh" ;;
    gcp) echo "$ROOT/start-gcp.sh" ;;
    oci) echo "$ROOT/start-oci.sh" ;;
    *) return 1 ;;
  esac
}

run_one() {
  local action="$1"
  local cloud="$2"
  shift 2
  local script
  script="$(script_for "$cloud")" || {
    echo "Nuvem inválida: $cloud" >&2
    return 1
  }
  "$script" "$action" "$@"
}

run_all() {
  local action="$1"
  shift
  local cloud failed=0
  for cloud in aws azure gcp oci; do
    echo ">> $action $cloud"
    if ! run_one "$action" "$cloud" "$@"; then
      failed=1
    fi
  done
  return "$failed"
}

menu() {
  local choice
  while true; do
    cat <<'EOF'

Floci
  1) Iniciar AWS
  2) Parar AWS
  3) Iniciar Azure
  4) Parar Azure
  5) Iniciar GCP
  6) Parar GCP
  7) Iniciar OCI
  8) Parar OCI
  9) Iniciar todas
  10) Parar todas
  0) Sair

EOF
    read -r -p "Opção: " choice || exit 0
    case "$choice" in
      1) run_one start aws || true ;;
      2) run_one stop aws || true ;;
      3) run_one start azure || true ;;
      4) run_one stop azure || true ;;
      5) run_one start gcp || true ;;
      6) run_one stop gcp || true ;;
      7) run_one start oci || true ;;
      8) run_one stop oci || true ;;
      9) run_all start || true ;;
      10) run_all stop || true ;;
      0) exit 0 ;;
      *) echo "Opção inválida." ;;
    esac
  done
}

if [[ $# -eq 0 ]]; then
  menu
fi

ACTION="$1"
TARGET="${2:-}"

case "$ACTION" in
  start|stop) ;;
  -h|--help|help) usage; exit 0 ;;
  *) usage >&2; exit 1 ;;
esac

if [[ -z "$TARGET" ]]; then
  usage >&2
  exit 1
fi

shift 2

case "$TARGET" in
  all) run_all "$ACTION" "$@" ;;
  aws|awd|azure|az|gcp|oci) run_one "$ACTION" "$TARGET" "$@" ;;
  *)
    echo "Nuvem inválida: $TARGET" >&2
    usage >&2
    exit 1
    ;;
esac
