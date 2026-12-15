# The front end as one image: the built static site, and the web server in front of the whole product.
# Built and run by the docker-compose.yml in the folder above.

# Stage 1: build the site. Node is needed only here; it is not in the final image.
FROM node:22-slim AS build
WORKDIR /app

# Dependencies first: this layer is rebuilt only when the lock file changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Caddy serves the built files and passes API calls on to the API container.
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
