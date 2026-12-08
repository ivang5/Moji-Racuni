# syntax=docker/dockerfile:1

# Servis web: build aplikacije + nginx, koji servira build i logoe i prosleđuje API backend-u.
# Pravi se iz ovog direktorijuma:
#   docker build -t moji-racuni-web moji_racuni_fe
# U konačnu sliku ide samo dist/ (Node i node_modules ostaju u fazi "build").

# Glavna verzija Node-a kao u .nvmrc
ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

COPY . .
# Bez VITE_API_BASE_URL: API je na istoj adresi kao aplikacija (/api/ prosleđuje nginx).
# Tekstualni fajlovi se odmah kompresuju (.gz pored originala), pa ih nginx šalje bez kompresije po zahtevu.
RUN npm run build \
    && find dist -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' -o -name '*.svg' -o -name '*.wasm' -o -name '*.txt' \) \
        -size +1k -exec gzip -9 --keep {} +


# Neprivilegovana nginx slika: radi kao korisnik nginx (UID 101) i sluša na portu 8080
FROM nginxinc/nginx-unprivileged:1.31-alpine-slim

# Podrazumevani server iz slike se zamenjuje sopstvenim (templates/)
RUN rm /etc/nginx/conf.d/default.conf

COPY docker/nginx/nginx.conf /etc/nginx/nginx.conf
COPY docker/nginx/snippets/ /etc/nginx/snippets/
COPY docker/nginx/templates/ /etc/nginx/templates/
COPY --chmod=755 docker/nginx/40-admin-location.sh /docker-entrypoint.d/
COPY --from=build /app/dist /usr/share/nginx/html

# envsubst menja samo promenljive WEB_* (ne i promenljive nginx-a); HSTS je podrazumevano isključen
ENV NGINX_ENVSUBST_FILTER=^WEB_ \
    WEB_HSTS_SECONDS=0

EXPOSE 8080
