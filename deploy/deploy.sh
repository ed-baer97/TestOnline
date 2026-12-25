#!/bin/sh
set -eu

IMAGE_PREFIX="${IMAGE_PREFIX:?Задайте IMAGE_PREFIX}"
IMAGE_TAG="${IMAGE_TAG:?Задайте IMAGE_TAG}"
EXPECTED_VERSION="${EXPECTED_VERSION:-}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
APP_DIR="$(dirname -- "$SCRIPT_DIR")"
cd "$APP_DIR"

if [ ! -f .env ]; then
  echo "Ошибка: не найден файл .env в ${APP_DIR}. Создайте его из .env.example." >&2
  exit 1
fi

if [ ! -f "$COMPOSE_FILE" ]; then
  echo "Ошибка: не найден файл ${COMPOSE_FILE} в ${APP_DIR}." >&2
  exit 1
fi

PREVIOUS_TAG=""
if [ -f .env.release ]; then
  PREVIOUS_TAG="$(grep -E '^IMAGE_TAG=' .env.release | tail -n 1 | cut -d= -f2- || true)"
fi

dc() {
  docker compose -f "$COMPOSE_FILE" "$@"
}

wait_healthy() {
  service="$1"
  timeout="$2"
  elapsed=0
  while [ "$elapsed" -lt "$timeout" ]; do
    ids="$(dc ps -q "$service" 2>/dev/null || true)"
    if [ -n "$ids" ]; then
      all_ok=1
      for cid in $ids; do
        status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo "missing")"
        if [ "$status" != "healthy" ]; then
          all_ok=0
          break
        fi
      done
      if [ "$all_ok" -eq 1 ]; then
        return 0
      fi
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done
  echo "Таймаут ожидания healthy для сервиса ${service} (${timeout}s)" >&2
  return 1
}

verify_http() {
  expected="$1"
  attempt=0
  max_attempts=10
  while [ "$attempt" -lt "$max_attempts" ]; do
    body="$(dc exec -T web wget -q -O - http://127.0.0.1/api/health 2>/dev/null || true)"
    case "$body" in
      *'"ok":true'*)
        if [ -z "$expected" ]; then
          return 0
        fi
        case "$body" in
          *"\"version\":\"${expected}\""*)
            return 0
            ;;
        esac
        ;;
    esac
    attempt=$((attempt + 1))
    sleep 2
  done
  echo "Проверка /api/health через Nginx не прошла (ожидалась версия: '${expected:-any}', ответ: '${body:-пусто}')" >&2
  return 1
}

deploy_tag() {
  tag="$1"
  export IMAGE_PREFIX IMAGE_TAG="$tag"
  echo "Развёртывание ${IMAGE_PREFIX}-{app,web}:${IMAGE_TAG}..."
  dc pull app web || return 1
  dc up -d postgres backup || return 1
  dc up -d --no-deps --force-recreate app || return 1
  wait_healthy app 60 || return 1
  # Всегда пересоздаём web после старта app, чтобы Nginx обновил IP контейнера app и отдал свежую статику.
  dc up -d --no-deps --force-recreate web || return 1
  wait_healthy web 45 || return 1
}

if deploy_tag "$IMAGE_TAG" && verify_http "$EXPECTED_VERSION"; then
  cat > .env.release <<EOF
IMAGE_PREFIX=${IMAGE_PREFIX}
IMAGE_TAG=${IMAGE_TAG}
EOF
  docker image prune -f --filter "until=168h" >/dev/null 2>&1 || true
  echo "Успешно развёрнута версия ${IMAGE_TAG}"
  exit 0
fi

echo "Деплой версии ${IMAGE_TAG} завершился ошибкой. Последние логи:" >&2
dc logs --tail=50 app web >&2 || true

if [ -n "$PREVIOUS_TAG" ] && [ "$PREVIOUS_TAG" != "$IMAGE_TAG" ]; then
  echo "Откат на предыдущую рабочую версию ${PREVIOUS_TAG}..." >&2
  if deploy_tag "$PREVIOUS_TAG" && verify_http ""; then
    echo "Откат на ${PREVIOUS_TAG} выполнен успешно." >&2
  else
    echo "Откат на ${PREVIOUS_TAG} также завершился ошибкой!" >&2
  fi
else
  echo "Предыдущая рабочая версия для отката не найдена." >&2
fi

exit 1
