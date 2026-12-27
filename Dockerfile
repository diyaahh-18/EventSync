ARG DEPS=registry
FROM node:24-bookworm-slim AS registry
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund --fetch-retries=1
FROM scratch AS local
COPY --from=runtime /node_modules /app/node_modules
FROM ${DEPS} AS dependencies
FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node --from=dependencies /app/node_modules ./node_modules
COPY --chown=node:node package*.json *.mjs *.js index.html pilot.html pilot.css foundation.css welcome.css study.pdf style.css guest.css demo.mp4 share.webp eventsync.svg ./
COPY --chown=node:node dist ./dist
RUN mkdir /data /backups && chown node:node /data /backups
ENV NODE_ENV=production DATA_DIR=/data HOST=0.0.0.0 PORT=4173
USER node
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1))"
CMD ["node","startup.mjs"]
