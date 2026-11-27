FROM node:20-alpine AS builder

WORKDIR /app

# Instala git e compiladores necessários
RUN apk add --no-cache git python3 make g++

COPY package.json ./
RUN npm install

COPY tsconfig.json ./
COPY src/ ./src/

RUN npm run build

# Remove dependências de desenvolvimento para manter a imagem leve
RUN npm prune --omit=dev

# Stage de Produção
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

COPY package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

# Diretório para persistência de dados de sessão e aquecimento
RUN mkdir -p /app/data

EXPOSE 3333

CMD ["node", "dist/index.js"]
