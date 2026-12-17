# TrailBase for Paysheet, built by Coolify. Mount a persistent volume at /app/traildepot.
FROM trailbase/trailbase:0.37.5

# The volume hides anything baked into /app/traildepot, so the repo's migrations and config
# are kept aside and copied in on each start. TrailBase applies new migrations at boot.
COPY traildepot/migrations/main /app/paysheet/migrations/main
COPY traildepot/config.textproto /app/paysheet/config.textproto

EXPOSE 4000
ENTRYPOINT ["tini", "--"]
CMD ["sh", "-c", "mkdir -p /app/traildepot/migrations/main && cp /app/paysheet/migrations/main/*.sql /app/traildepot/migrations/main/ && cp /app/paysheet/config.textproto /app/traildepot/config.textproto && exec /app/trail --depot /app/traildepot run --address 0.0.0.0:4000 --cors-allowed-origins https://earljohn004.github.io --cors-allowed-origins http://localhost:5173"]

HEALTHCHECK CMD curl --fail http://localhost:4000/api/healthcheck || exit 1
