FROM node:24-bookworm-slim

WORKDIR /app

# There are no runtime dependencies, so there is nothing to install.
COPY package.json ./
COPY src ./src

USER node

EXPOSE 8080

CMD ["node", "src/main.ts"]
