# Tahap build: butuh semua dependensi (TypeScript, Vite) untuk membangun tampilan.
FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Tahap jalan: hanya dependensi produksi, server dijalankan langsung oleh Node 24.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
ENV DB_PATH=/data/stok-obat.db
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src/shared ./src/shared
VOLUME /data
EXPOSE 3001
CMD ["node", "server/index.ts", "--prod"]
