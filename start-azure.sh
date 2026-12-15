#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA="$ROOT/AZURE/data"
ACTION="${1:-}"

usage() {
  echo "Uso: $(basename "$0") start|stop [opções do floci]" >&2
  exit 1
}

[[ -n "$ACTION" ]] || usage
shift

case "$ACTION" in
  start)
    mkdir -p "$DATA"
    exec floci az start --persist "$DATA" "$@"
    ;;
  stop)
    exec floci az stop "$@"
    ;;
  *)
    usage
    ;;
esac
