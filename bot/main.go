package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

type Message struct {
	Role      string    `json:"role"`
	Text      string    `json:"text"`
	CreatedAt time.Time `json:"createdAt"`
}

type Bot struct {
	provider Provider
	dir      string
	busy     sync.Map
	slots    chan struct{}
}

func main() {
	bot := &Bot{dir: "/data", slots: make(chan struct{}, 8)}
	if key := strings.TrimSpace(os.Getenv("ANTHROPIC_API_KEY")); key != "" {
		model := strings.TrimSpace(os.Getenv("ANTHROPIC_MODEL"))
		if model == "" {
			model = "claude-haiku-5-5"
		}
		bot.provider = Claude{
			client:   &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }},
			endpoint: "https://api.anthropic.com/v1/messages", key: key, model: model,
		}
	} else {
		log.Print("Bot disabled: ANTHROPIC_API_KEY is missing")
	}
	srv := http.Server{Addr: ":8080", Handler: bot, ReadTimeout: 10 * time.Second, WriteTimeout: 75 * time.Second, IdleTimeout: 60 * time.Second}
	log.Fatal(srv.ListenAndServe())
}

func (b *Bot) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "private, no-store")
	fail := func(code int, msg string) {
		w.WriteHeader(code)
		json.NewEncoder(w).Encode(map[string]string{"message": msg})
	}
	if r.URL.Path != "/api/bot/messages" {
		fail(404, "Not found.")
		return
	}
	id, err := strconv.ParseUint(r.Header.Get("X-User-Id"), 10, 63)
	if err != nil || id == 0 {
		fail(401, "Log in to chat.")
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodPost {
		fail(405, "Unsupported method.")
		return
	}
	if r.Method == http.MethodPost {
		if b.provider == nil {
			fail(503, "The bot is not configured.")
			return
		}
		if _, busy := b.busy.LoadOrStore(id, true); busy {
			fail(409, "Please wait for the previous reply.")
			return
		}
		defer b.busy.Delete(id)
		select {
		case b.slots <- struct{}{}:
			defer func() { <-b.slots }()
		default:
			fail(429, "The bot is busy. Try again shortly.")
			return
		}
	}
	path := filepath.Join(b.dir, strconv.FormatUint(id, 10)+".json")
	messages := []Message{}
	data, err := os.ReadFile(path)
	if err == nil {
		err = json.Unmarshal(data, &messages)
	}
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		fail(500, "Could not load conversation.")
		return
	}
	if r.Method == http.MethodPost {
		kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if kind != "application/json" {
			fail(415, "Expected JSON.")
			return
		}
		var input struct {
			Text string `json:"text"`
		}
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384))
		dec.DisallowUnknownFields()
		if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF {
			fail(400, "Invalid message.")
			return
		}
		text := strings.TrimSpace(input.Text)
		if text == "" || utf8.RuneCountInString(text) > 2000 {
			fail(400, "Enter a message of up to 2000 characters.")
			return
		}
		messages = append(messages, Message{"user", text, time.Now().UTC()})
		ctx, cancel := context.WithTimeout(r.Context(), 60*time.Second)
		defer cancel()
		reply, err := b.provider.Reply(ctx, messages[max(0, len(messages)-21):])
		if errors.Is(err, errLimited) {
			fail(429, "The bot has reached its rate limit. Try again later.")
			return
		}
		if err != nil {
			log.Printf("Bot provider failed: %v", err)
			fail(502, "Could not get a reply.")
			return
		}
		messages = append(messages, Message{"assistant", reply, time.Now().UTC()})
		messages = messages[max(0, len(messages)-100):]
		if err = save(path, messages); err != nil {
			fail(500, "Could not save conversation.")
			return
		}
	}
	json.NewEncoder(w).Encode(map[string]any{"configured": b.provider != nil, "messages": messages})
}

// Replace the entire conversation atomically so readers never see a partial turn.
func save(path string, messages []Message) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".conversation-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(messages)
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}
