# Companion and its three Fiber nodes on one server.
# Needs a permanent disk mounted at /data, and ORIGIN set to the public HTTPS address.
FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl tini && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL -o /tmp/fnn.tgz https://github.com/nervosnetwork/fiber/releases/download/v0.10.1/fnn_v0.10.1-x86_64-linux-portable.tar.gz \
 && echo "a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7  /tmp/fnn.tgz" | sha256sum -c - \
 && mkdir -p /opt/fiber && tar xzf /tmp/fnn.tgz -C /opt/fiber && rm /tmp/fnn.tgz
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY public public
COPY web web
COPY server server
COPY scripts scripts
RUN npm run build
ENV PORT=8080 CHANNEL_CKB=1000 FIBER_HOME=/data/fiber FIBER_BIN=/opt/fiber DATA_FILE=/data/companion.json
EXPOSE 8080
ENTRYPOINT ["tini", "--"]
CMD ["node", "scripts/cloud.mjs"]
