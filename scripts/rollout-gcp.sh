#!/usr/bin/env bash
set -euo pipefail

# Build, push, and roll out LogHunt services to GKE Autopilot.
# Usage:
#   ./scripts/rollout-gcp.sh [TAG] [--services web,identity-service]
# Examples:
#   ./scripts/rollout-gcp.sh 1.0.2
#   ./scripts/rollout-gcp.sh 1.0.3 --services web

if ! command -v gcloud >/dev/null 2>&1 && [[ -d "$HOME/google-cloud-sdk/bin" ]]; then
  export PATH="$HOME/google-cloud-sdk/bin:$PATH"
fi

TAG=""
SERVICES_CSV="web,api-gateway,identity-service,records-service,audit-service"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --services)
      SERVICES_CSV="${2:?--services requires a comma-separated list}"
      shift 2
      ;;
    -h|--help)
      sed -n '3,10p' "$0"
      exit 0
      ;;
    *)
      if [[ -z "$TAG" ]]; then
        TAG="$1"
        shift
      else
        echo "Unknown argument: $1" >&2
        exit 1
      fi
      ;;
  esac
done

if [[ -z "$TAG" ]]; then
  TAG=$(git rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M%S)
fi

PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"
REGION="${GCP_REGION:-northamerica-northeast1}"
NAMESPACE="${K8S_NAMESPACE:-loghunt}"
REPO_PREFIX="${REGION}-docker.pkg.dev/${PROJECT_ID}/loghunt"

if [[ -z "$PROJECT_ID" ]]; then
  echo "Error: GCP project ID not set. Run 'gcloud config set project <PROJECT_ID>' or set GCP_PROJECT_ID." >&2
  exit 1
fi

IFS=',' read -r -a SERVICES <<< "$SERVICES_CSV"

dockerfile_for() {
  case "$1" in
    web) echo "infra/docker/Dockerfile.web" ;;
    api-gateway|identity-service|records-service|audit-service) echo "services/$1/Dockerfile" ;;
    *)
      echo "Unknown service: $1" >&2
      exit 1
      ;;
  esac
}

echo "Rolling out tag '${TAG}' to project '${PROJECT_ID}' (${REGION}, namespace '${NAMESPACE}')"
echo "Services: ${SERVICES[*]}"

for svc in "${SERVICES[@]}"; do
  df=$(dockerfile_for "$svc")
  img="${REPO_PREFIX}/${svc}:${TAG}"
  echo "==> Building ${img} (${df})"
  docker build --platform linux/amd64 -f "$df" -t "$img" .
done

for svc in "${SERVICES[@]}"; do
  img="${REPO_PREFIX}/${svc}:${TAG}"
  echo "==> Pushing ${img}"
  docker push "$img"
done

for svc in "${SERVICES[@]}"; do
  img="${REPO_PREFIX}/${svc}:${TAG}"
  echo "==> Updating deployment/${svc} -> ${img}"
  kubectl -n "$NAMESPACE" set image "deployment/${svc}" "${svc}=${img}"
done

for svc in "${SERVICES[@]}"; do
  echo "==> Waiting for deployment/${svc} rollout"
  kubectl -n "$NAMESPACE" rollout status "deployment/${svc}" --timeout=180s
done

echo "Rollout of tag '${TAG}' complete."
