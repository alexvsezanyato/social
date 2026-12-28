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
	BotInfo
	dir   string
	busy  sync.Map
	slots chan struct{}
}

func main() {
	f, err := os.Open("config/bots.json")
	if err != nil {
		log.Fatal(err)
	}
	catalog, err := loadCatalog("/data", f)
	f.Close()
	if err != nil {
		log.Fatal(err)
	}
	srv := http.Server{Addr: ":8080", Handler: catalog, ReadTimeout: 10 * time.Second, WriteTimeout: 75 * time.Second, IdleTimeout: 60 * time.Second}
	log.Fatal(srv.ListenAndServe())
}

func (b *Bot) conversation(w http.ResponseWriter, r *http.Request, id uint64) {
	if r.Method != http.MethodGet && r.Method != http.MethodPost {
		fail(w, 405, "Unsupported method.")
		return
	}
	if r.Method == http.MethodPost {
		if b.provider == nil {
			fail(w, 503, "The bot is not configured.")
			return
		}
		if _, busy := b.busy.LoadOrStore(id, true); busy {
			fail(w, 409, "Please wait for the previous reply.")
			return
		}
		defer b.busy.Delete(id)
		select {
		case b.slots <- struct{}{}:
			defer func() { <-b.slots }()
		default:
			fail(w, 429, "The bot is busy. Try again shortly.")
			return
		}
	}
	// Preserve both original file names. New histories are scoped by provider and bot.
	prefix := b.Kind + "_" + b.ID + "_"
	if b.Kind == "ollama" && b.ID == "gemma" {
		prefix = "ollama-"
	}
	if b.Kind == "anthropic" && b.ID == "claude" {
		prefix = ""
	}
	path := filepath.Join(b.dir, prefix+strconv.FormatUint(id, 10)+".json")
	messages := []Message{}
	data, err := os.ReadFile(path)
	if err == nil {
		err = json.Unmarshal(data, &messages)
	}
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		fail(w, 500, "Could not load conversation.")
		return
	}
	if r.Method == http.MethodPost {
		kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if kind != "application/json" {
			fail(w, 415, "Expected JSON.")
			return
		}
		var input struct {
			Text     string `json:"text"`
			Provider string `json:"provider"`
		}
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384))
		dec.DisallowUnknownFields()
		if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF {
			fail(w, 400, "Invalid message.")
			return
		}
		if input.Provider != "" && input.Provider != b.Kind {
			fail(w, 409, "The provider changed. Reload the conversation before sending.")
			return
		}
		text := strings.TrimSpace(input.Text)
		if text == "" || utf8.RuneCountInString(text) > 2000 {
			fail(w, 400, "Enter a message of up to 2000 characters.")
			return
		}
		messages = append(messages, Message{"user", text, time.Now().UTC()})
		ctx, cancel := context.WithTimeout(r.Context(), 60*time.Second)
		defer cancel()
		reply, err := b.provider.Reply(ctx, messages[max(0, len(messages)-21):])
		if errors.Is(err, errModelMissing) {
			fail(w, 422, "This model is not installed in Ollama. Ask the administrator to download it.")
			return
		}
		if errors.Is(err, errLimited) {
			fail(w, 429, "The bot has reached its rate limit. Try again later.")
			return
		}
		if err != nil {
			log.Printf("Bot provider failed: %v", err)
			fail(w, 502, "Could not get a reply.")
			return
		}
		messages = append(messages, Message{"assistant", reply, time.Now().UTC()})
		messages = messages[max(0, len(messages)-100):]
		if err = save(path, messages); err != nil {
			fail(w, 500, "Could not save conversation.")
			return
		}
	}
	json.NewEncoder(w).Encode(struct {
		BotInfo
		Messages []Message `json:"messages"`
	}{b.BotInfo, messages})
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
