#!/usr/bin/env bash
# Postgres descartável para testar migrations do Supabase.
#   pg-local.sh start   -> sobe na porta 54329, cria o banco "t" com o shim do Supabase
#   pg-local.sh psql    -> abre o psql nesse banco (aceita -c/-f como o psql)
#   pg-local.sh stop    -> desliga e apaga tudo
# PGTEST_PORT=55001 pg-local.sh ... usa outra porta (testes em paralelo).
# Precisa de um Postgres instalado (procura /usr/lib/postgresql/*/bin).
set -euo pipefail
PORT="${PGTEST_PORT:-54329}"   # outra porta se houver mais de um teste ao mesmo tempo
DIR="/var/tmp/pg-migration-test-$PORT"
HERE="$(cd "$(dirname "$0")" && pwd)"
BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -n "$BIN" ] || { echo "Postgres não encontrado (instale postgresql)"; exit 1; }
as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
PSQL="psql -X -q -v ON_ERROR_STOP=1 -h $DIR -p $PORT -U postgres"
case "${1:-}" in
  start)
    rm -rf "$DIR"; mkdir -p "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"
    as_pg "$BIN/initdb -D $DIR/data -A trust -U postgres >/dev/null"
    as_pg "$BIN/pg_ctl -D $DIR/data -o '-p $PORT -k $DIR' -l $DIR/log start >/dev/null"
    $PSQL -c "create database t" && $PSQL -d t -f "$HERE/supabase-shim.sql"
    echo "pronto: $0 psql -f arquivo.sql  (ou -c \"select ...\")"
    ;;
  psql) shift; $PSQL -d t "$@" ;;
  stop)
    as_pg "$BIN/pg_ctl -D $DIR/data stop -m fast" >/dev/null 2>&1 || true
    rm -rf "$DIR"; echo "desligado"
    ;;
  *) echo "uso: $0 start|psql|stop"; exit 1 ;;
esac
