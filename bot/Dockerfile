FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
ARG GOMAXPROCS
RUN CGO_ENABLED=0 go build -trimpath -o /bot .

FROM alpine:3.23
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=build /bot /usr/local/bin/bot
COPY config/bots.json /config/bots.json
USER 65534:65534
ENTRYPOINT ["/usr/local/bin/bot"]
