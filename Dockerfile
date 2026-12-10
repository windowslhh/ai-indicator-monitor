FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV HOST=0.0.0.0
ENV PORT=8787
ENV DATA_DIR=/data
VOLUME /data
EXPOSE 8787
CMD ["npm", "start"]
