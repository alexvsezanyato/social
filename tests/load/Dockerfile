FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY client.go main.go ./
ARG GOMAXPROCS
RUN CGO_ENABLED=0 go build -trimpath -o /load .
FROM alpine:3.23
COPY --from=build /load /load
USER 65534:65534
ENTRYPOINT ["/load"]
