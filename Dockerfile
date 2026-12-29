# Imagem que já roda sem usuário root, na porta 8080
FROM nginxinc/nginx-unprivileged:stable-alpine

COPY src/ /usr/share/nginx/html/

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/health.json || exit 1
