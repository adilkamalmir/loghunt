# Inbound Email Forwarding Runbook (Gmail Pub/Sub & SMTP Inbound)

This runbook connects real incoming forwarded emails to LogHunt's `POST /api/v1/inbound/email` webhook on GKE (`https://34.8.100.239.nip.io/api/v1/inbound/email`).

## Option A — Gmail / Google Workspace via Cloud Pub/Sub + Cloud Run Bridge

1. **Create Pub/Sub Topic & Grant Gmail Publish Rights**:
   ```bash
   export PROJECT_ID="sylvan-cycle-424700-c4"
   export REGION="northamerica-northeast1"

   gcloud pubsub topics create loghunt-gmail-inbound --project="$PROJECT_ID"
   gcloud pubsub topics add-iam-policy-binding loghunt-gmail-inbound \
     --project="$PROJECT_ID" \
     --member="serviceAccount:gmail-api-push@system.gserviceaccount.com" \
     --role="roles/pubsub.publisher"
   ```

2. **Deploy the Bridge Receiver (`infra/inbound-email-bridge/gmail-pubsub-handler.mjs`)**:
   ```bash
   # Deploy to Cloud Run (authenticated or behind Pub/Sub push OIDC)
   gcloud run deploy loghunt-inbound-bridge \
     --source=infra/inbound-email-bridge \
     --region="$REGION" \
     --set-env-vars="LOGHUNT_GATEWAY_URL=https://34.8.100.239.nip.io" \
     --set-secrets="INBOUND_EMAIL_WEBHOOK_SECRET=loghunt-inbound-email-secret:latest"
   ```

3. **Attach Push Subscription, Set OAuth Refresh Credentials & 6-Day `users.watch()` Renewal**:
   ```bash
   export BRIDGE_URL=$(gcloud run services describe loghunt-inbound-bridge --region="$REGION" --format='value(status.url)')
   gcloud pubsub subscriptions create loghunt-gmail-inbound-sub \
     --topic=loghunt-gmail-inbound \
     --push-endpoint="${BRIDGE_URL}/"

   # Store Gmail OAuth refresh credentials and attach to loghunt-inbound-bridge
   printf '%s' "$GMAIL_CLIENT_ID" | gcloud secrets create loghunt-gmail-client-id --data-file=-
   printf '%s' "$GMAIL_CLIENT_SECRET" | gcloud secrets create loghunt-gmail-client-secret --data-file=-
   printf '%s' "$GMAIL_REFRESH_TOKEN" | gcloud secrets create loghunt-gmail-refresh-token --data-file=-

   gcloud run services update loghunt-inbound-bridge --region="$REGION" \
     --set-secrets="INBOUND_EMAIL_WEBHOOK_SECRET=loghunt-inbound-email-secret:latest,GMAIL_CLIENT_ID=loghunt-gmail-client-id:latest,GMAIL_CLIENT_SECRET=loghunt-gmail-client-secret:latest,GMAIL_REFRESH_TOKEN=loghunt-gmail-refresh-token:latest"

   # Trigger initial users.watch() and schedule renewal every 6 days
   export INBOUND_SECRET=$(gcloud secrets versions access latest --secret=loghunt-inbound-email-secret)
   curl -X POST "${BRIDGE_URL}/renew-watch" -H "X-LogHunt-Inbound-Secret: ${INBOUND_SECRET}"

   gcloud scheduler jobs create http loghunt-gmail-watch-renew \
     --location="$REGION" \
     --schedule="0 0 */6 * *" \
     --uri="${BRIDGE_URL}/renew-watch" \
     --http-method=POST \
     --headers="X-LogHunt-Inbound-Secret=${INBOUND_SECRET}"
   ```

## Option B — Custom Domain SMTP Inbound (Postmark / SendGrid / Mailgun)

1. Point your custom domain MX records (matching `INBOUND_EMAIL_DOMAIN`) to your transactional inbound mail provider.
2. Configure the provider's inbound webhook to `POST` to `${BRIDGE_URL}/smtp-inbound` (or directly to `https://34.8.100.239.nip.io/api/v1/inbound/email` with header `X-LogHunt-Inbound-Secret` from `loghunt-inbound-email-secret`).
