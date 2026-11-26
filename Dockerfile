FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg git ca-certificates gosu tini \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force
COPY server.js whatsapp.js utils.js ./
COPY docker-entrypoint.sh /usr/local/bin/sticker-entrypoint
RUN chmod 755 /usr/local/bin/sticker-entrypoint && mkdir -p /app/session && chown node:node /app/session
ENV NODE_ENV=production HOST=0.0.0.0 SESSION_DIR=/app/session
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini","--","/usr/local/bin/sticker-entrypoint"]
CMD ["node","server.js"]
