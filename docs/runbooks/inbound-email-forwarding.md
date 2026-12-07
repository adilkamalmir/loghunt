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

3. **Attach Push Subscription & 7-Day `users.watch()` Renewal**:
   ```bash
   export BRIDGE_URL=$(gcloud run services describe loghunt-inbound-bridge --region="$REGION" --format='value(status.url)')
   gcloud pubsub subscriptions create loghunt-gmail-inbound-sub \
     --topic=loghunt-gmail-inbound \
     --push-endpoint="${BRIDGE_URL}/"
   ```
   Call Gmail API `users.watch()` specifying `topicName: "projects/sylvan-cycle-424700-c4/topics/loghunt-gmail-inbound"` and schedule a Cloud Scheduler job every 6 days to renew the watch.

## Option B — Custom Domain SMTP Inbound (Postmark / SendGrid / Mailgun)

1. Point your custom domain MX records (matching `INBOUND_EMAIL_DOMAIN`) to your transactional inbound mail provider.
2. Configure the provider's inbound webhook to `POST` to `${BRIDGE_URL}/smtp-inbound` (or directly to `https://34.8.100.239.nip.io/api/v1/inbound/email` with header `X-LogHunt-Inbound-Secret` from `loghunt-inbound-email-secret`).
