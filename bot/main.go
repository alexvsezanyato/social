package main

import (
	"log"
	"net/http"
	"os"
	"time"
)

type Message struct {
	Role      string    `json:"role"`
	Text      string    `json:"text"`
	CreatedAt time.Time `json:"createdAt"`
}

type Bot struct {
	provider Provider
	BotInfo
}

func main() {
	f, err := os.Open("config/bots.json")
	if err != nil {
		log.Fatal(err)
	}
	catalog, err := loadCatalog(f)
	f.Close()
	if err != nil {
		log.Fatal(err)
	}
	if len(os.Args) > 1 && os.Args[1] == "worker" {
		catalog.work()
		return
	}
	srv := http.Server{Addr: ":8080", Handler: catalog, ReadTimeout: 10 * time.Second, WriteTimeout: 75 * time.Second, IdleTimeout: 60 * time.Second}
	log.Fatal(srv.ListenAndServe())
}
