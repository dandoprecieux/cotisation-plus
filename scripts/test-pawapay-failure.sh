#!/usr/bin/env bash
set -euo pipefail

: "${PAWAPAY_API_TOKEN:?La variable PAWAPAY_API_TOKEN doit être configurée.}"

BASE_URL="${PAWAPAY_BASE_URL:-https://api.sandbox.pawapay.io}"
DEPOSIT_ID="$(cat /proc/sys/kernel/random/uuid)"
CREATE_RESPONSE="/tmp/pawapay-failure-create.json"
STATUS_RESPONSE="/tmp/pawapay-failure-status.json"

curl --silent --show-error --fail-with-body \
  --request POST "${BASE_URL}/v2/deposits" \
  --header "Authorization: Bearer ${PAWAPAY_API_TOKEN}" \
  --header "Content-Type: application/json" \
  --data "{\"depositId\":\"${DEPOSIT_ID}\",\"amount\":\"1\",\"currency\":\"XOF\",\"payer\":{\"type\":\"MMO\",\"accountDetails\":{\"phoneNumber\":\"2250734567030\",\"provider\":\"ORANGE_CIV\"}},\"clientReferenceId\":\"cotisation-plus-failure-${DEPOSIT_ID}\",\"customerMessage\":\"Cotisation test echec\"}" \
  > "${CREATE_RESPONSE}"

echo "Dépôt sandbox d’échec soumis : ${DEPOSIT_ID}"
echo "Réponse de création : $(cat "${CREATE_RESPONSE}")"

for attempt in $(seq 1 15); do
  sleep 2
  curl --silent --show-error --fail-with-body \
    --header "Authorization: Bearer ${PAWAPAY_API_TOKEN}" \
    --header "Content-Type: application/json" \
    "${BASE_URL}/v2/deposits/${DEPOSIT_ID}" > "${STATUS_RESPONSE}"

  if grep --quiet '"status":"FAILED"' "${STATUS_RESPONSE}"; then
    echo "Statut final confirmé : FAILED"
    echo "Détail : $(cat "${STATUS_RESPONSE}")"
    exit 0
  fi

  echo "Contrôle ${attempt}/15 : paiement pas encore finalisé."
done

echo "Le dépôt n’a pas atteint FAILED dans le délai de contrôle." >&2
echo "Dernière réponse : $(cat "${STATUS_RESPONSE}")" >&2
exit 1
