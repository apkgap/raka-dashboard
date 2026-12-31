# syntax=docker/dockerfile:1

FROM golang:alpine AS builder
WORKDIR /src

RUN apk add --no-cache ca-certificates git tzdata

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api \
 && CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate \
 && CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/createuser ./cmd/createuser

FROM alpine:3.21
WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata \
 && adduser -D -H -u 10001 appuser

COPY --from=builder /out/api /app/api
COPY --from=builder /out/migrate /app/migrate
COPY --from=builder /out/createuser /app/createuser
COPY --from=builder /src/migrations /app/migrations

ENV APP_ENV=production
ENV PORT=8080
ENV TZ=Asia/Bangkok

EXPOSE 8080
USER appuser

CMD ["/app/api"]
