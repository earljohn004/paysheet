# PocketBase for Paysheet, built by Coolify. Volumes: /app/pb_data (data) and /app/pb_hooks.
FROM ghcr.io/coollabsio/pocketbase:0.42.2
# Applied at boot, in file name order.
COPY pb_migrations /app/pb_migrations
