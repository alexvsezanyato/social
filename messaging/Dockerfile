FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go schema.sql ./
ARG GOMAXPROCS
RUN CGO_ENABLED=0 go build -trimpath -o /messaging .

FROM alpine:3.23
COPY --from=build /messaging /usr/local/bin/messaging
USER 65534:65534
ENTRYPOINT ["/usr/local/bin/messaging"]
