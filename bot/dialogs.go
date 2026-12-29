package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

const dialogLimit = 30

var dialogID = regexp.MustCompile("^[0-9a-f]{32}$")

type Conversation struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	Messages  []Message `json:"messages"`
	UpdatedAt time.Time `json:"updatedAt"`
}

func (b *Bot) conversationPath(id uint64, key string) string {
	if key != "legacy" {
		return filepath.Join(b.dir, "dialog_"+b.Kind+"_"+b.ID+"_"+strconv.FormatUint(id, 10)+"_"+key+".json")
	}
	// Preserve both original file names for the legacy single-conversation endpoint.
	prefix := b.Kind + "_" + b.ID + "_"
	if b.Kind == "ollama" && b.ID == "gemma" {
		prefix = "ollama-"
	}
	if b.Kind == "anthropic" && b.ID == "claude" {
		prefix = ""
	}
	return filepath.Join(b.dir, prefix+strconv.FormatUint(id, 10)+".json")
}

func (b *Bot) readDialog(user uint64, key string) (Conversation, error) {
	var item Conversation
	if key != "legacy" && !dialogID.MatchString(key) {
		return item, os.ErrNotExist
	}
	data, err := os.ReadFile(b.conversationPath(user, key))
	if err != nil {
		return item, err
	}
	if key == "legacy" && strings.HasPrefix(strings.TrimSpace(string(data)), "[") {
		item.ID = key
		item.Title = b.Name
		err = json.Unmarshal(data, &item.Messages)
		if n := len(item.Messages); n > 0 {
			item.UpdatedAt = item.Messages[n-1].CreatedAt
		}
	} else {
		err = json.Unmarshal(data, &item)
	}
	return item, err
}

func dialogError(w http.ResponseWriter, err error) {
	if errors.Is(err, os.ErrNotExist) {
		fail(w, 404, "Conversation not found.")
		return
	}
	fail(w, 500, "Could not load conversation.")
}

func (b *Bot) dialogKeys(user uint64) ([]string, error) {
	keys := []string{}
	if _, err := os.Stat(b.conversationPath(user, "legacy")); err == nil {
		keys = append(keys, "legacy")
	} else if !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	prefix := strings.TrimSuffix(b.conversationPath(user, ""), ".json")
	files, err := filepath.Glob(prefix + "*.json")
	for _, path := range files {
		key := strings.TrimSuffix(strings.TrimPrefix(path, prefix), ".json")
		if dialogID.MatchString(key) {
			keys = append(keys, key)
		}
	}
	return keys, err
}

func (b *Bot) dialogs(w http.ResponseWriter, r *http.Request, user uint64) {
	if r.Method == http.MethodGet {
		keys, err := b.dialogKeys(user)
		if err != nil {
			dialogError(w, err)
			return
		}
		items := make([]Conversation, 0, len(keys))
		for _, key := range keys {
			item, err := b.readDialog(user, key)
			if err != nil {
				dialogError(w, err)
				return
			}
			item.Messages = nil
			items = append(items, item)
		}
		json.NewEncoder(w).Encode(items)
		return
	}
	if r.Method != http.MethodPost && r.Method != http.MethodPatch {
		fail(w, 405, "Unsupported method.")
		return
	}
	if kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type")); kind != "application/json" {
		fail(w, 415, "Expected JSON.")
		return
	}
	if _, busy := b.busy.LoadOrStore(user, true); busy {
		fail(w, 409, "Please wait for the previous reply.")
		return
	}
	defer b.busy.Delete(user)
	var item Conversation
	if r.Method == http.MethodPost {
		keys, err := b.dialogKeys(user)
		if err != nil {
			dialogError(w, err)
			return
		}
		if len(keys) >= dialogLimit {
			fail(w, 409, "You can create up to 30 conversations with this bot.")
			return
		}
		var id [16]byte
		if _, err := rand.Read(id[:]); err != nil {
			fail(w, 500, "Could not create conversation.")
			return
		}
		item = Conversation{ID: hex.EncodeToString(id[:]), Title: "New conversation " + strconv.Itoa(len(keys)+1), Messages: []Message{}, UpdatedAt: time.Now().UTC()}
	} else {
		var input struct {
			ID    string
			Title string
		}
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		dec.DisallowUnknownFields()
		if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF {
			fail(w, 400, "Invalid conversation.")
			return
		}
		title := strings.TrimSpace(input.Title)
		if title == "" || utf8.RuneCountInString(title) > 80 {
			fail(w, 400, "Enter a title of up to 80 characters.")
			return
		}
		var err error
		item, err = b.readDialog(user, input.ID)
		if err != nil {
			dialogError(w, err)
			return
		}
		item.Title = title
	}
	if err := save(b.conversationPath(user, item.ID), item); err != nil {
		fail(w, 500, "Could not save conversation.")
		return
	}
	item.Messages = nil
	json.NewEncoder(w).Encode(item)
}
