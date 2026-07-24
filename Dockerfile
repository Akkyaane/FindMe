FROM node:25.6.1-alpine3.23 AS base
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install

FROM base AS dev
COPY src src
COPY utils utils
COPY tsconfig.json tsconfig.json
EXPOSE 3000
CMD npm run dev


FROM base AS builder
COPY src src
COPY utils utils
COPY tsconfig.json tsconfig.json
COPY tsconfig.build.json tsconfig.build.json
RUN npm run build

FROM node:25.6.1-alpine3.23 AS production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
EXPOSE 3000
CMD npm run start