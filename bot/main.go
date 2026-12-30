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
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

const historyPairs = 50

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
	key := r.URL.Query().Get("conversation")
	if key == "" {
		key = "legacy"
	}
	dialog, err := b.readDialog(id, key)
	if errors.Is(err, os.ErrNotExist) && key == "legacy" && !r.URL.Query().Has("conversation") {
		if r.Method == http.MethodPost {
			keys, listErr := b.dialogKeys(id)
			if listErr != nil {
				dialogError(w, listErr)
				return
			}
			if len(keys) >= dialogLimit {
				fail(w, 409, "Conversation limit reached.")
				return
			}
		}
		dialog = Conversation{ID: key, Title: b.Name, Messages: []Message{}}
	} else if err != nil {
		dialogError(w, err)
		return
	}
	messages := dialog.Messages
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
		// The stored history is already bounded. Include every retained turn
		// of this dialog, followed by the user's current message.
		reply, err := b.provider.Reply(ctx, messages)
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
		messages = messages[max(0, len(messages)-2*historyPairs):]
		dialog.Messages = messages
		dialog.UpdatedAt = time.Now().UTC()
		err = save(b.conversationPath(id, key), dialog)
		if err != nil {
			fail(w, 500, "Could not save conversation.")
			return
		}
	}
	json.NewEncoder(w).Encode(struct {
		BotInfo
		Messages       []Message `json:"messages"`
		ConversationID string    `json:"conversationId,omitempty"`
		Title          string    `json:"title,omitempty"`
	}{b.BotInfo, messages, dialog.ID, dialog.Title})
}

// Replace the entire conversation atomically so readers never see a partial turn.
func save(path string, value any) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".conversation-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(value)
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}
