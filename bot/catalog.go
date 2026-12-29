package main

import (
	"cmp"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
)

type Definition struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Provider string `json:"provider"`
	Model    string `json:"model"`
	System   string `json:"system,omitempty"`
}

type BotInfo struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Kind       string `json:"provider"`
	Model      string `json:"model"`
	Configured bool   `json:"configured"`
}

type Catalog struct {
	list     []BotInfo
	bots     map[string]*Bot
	legacyID string
}

var validID = regexp.MustCompile("^[a-z][a-z0-9_-]{0,63}$")

func loadCatalog(dir string, config io.Reader) (*Catalog, error) {
	var defs []Definition
	decoder := json.NewDecoder(config)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&defs); err != nil {
		return nil, err
	}
	if decoder.Decode(new(any)) != io.EOF || defs == nil {
		return nil, fmt.Errorf("expected an array of bots")
	}
	c := &Catalog{list: []BotInfo{}, bots: make(map[string]*Bot), legacyID: "claude"}
	if os.Getenv("BOT_PROVIDER") == "ollama" {
		c.legacyID = "gemma"
	}
	local, cloud := make(chan struct{}, 1), make(chan struct{}, 8)
	for _, d := range defs {
		d.Name = strings.TrimSpace(d.Name)
		d.Model = strings.TrimSpace(d.Model)
		if !validID.MatchString(d.ID) || c.bots[d.ID] != nil || d.Name == "" {
			return nil, fmt.Errorf("invalid name, invalid or duplicate id %q", d.ID)
		}
		client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		b := &Bot{dir: dir, BotInfo: BotInfo{ID: d.ID, Name: d.Name, Kind: d.Provider, Model: d.Model}}
		switch d.Provider {
		case "ollama":
			b.slots = local
			b.Model = cmp.Or(d.Model, "gemma3:1b")
			base := cmp.Or(strings.TrimSpace(os.Getenv("OLLAMA_BASE_URL")), "http://127.0.0.1:11434")
			o := newOllama(client, base, b.Model)
			o.system = d.System
			b.provider = o
		case "anthropic":
			b.slots = cloud
			b.Model = cmp.Or(d.Model, strings.TrimSpace(os.Getenv("ANTHROPIC_MODEL")), "claude-haiku-5-5")
			if key := strings.TrimSpace(os.Getenv("ANTHROPIC_API_KEY")); key != "" {
				b.provider = Claude{client: client, endpoint: "https://api.anthropic.com/v1/messages", key: key, model: b.Model, system: d.System}
			}
		default:
			return nil, fmt.Errorf("unknown provider %q for %s", d.Provider, d.ID)
		}
		b.Configured = b.provider != nil
		c.bots[d.ID] = b
		c.list = append(c.list, b.BotInfo)
	}
	return c, nil
}

func fail(w http.ResponseWriter, code int, msg string) {
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]string{"message": msg})
}

func (c *Catalog) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "private, no-store")
	id, err := strconv.ParseUint(r.Header.Get("X-User-Id"), 10, 63)
	if err != nil || id == 0 {
		fail(w, 401, "Log in to chat.")
		return
	}
	if r.URL.Path == "/api/bots" && r.Method == http.MethodGet {
		json.NewEncoder(w).Encode(c.list)
		return
	}
	if r.URL.Path == "/api/bot/conversations" {
		key := r.URL.Query().Get("bot")
		b := c.bots[key]
		if b == nil {
			fail(w, 404, "Bot not found.")
			return
		}
		b.dialogs(w, r, id)
		return
	}
	if r.URL.Path != "/api/bot/messages" {
		fail(w, 404, "Not found.")
		return
	}
	key := r.URL.Query().Get("bot")
	if key == "" || key == "1" {
		key = c.legacyID
	}
	b := c.bots[key]
	if b == nil {
		fail(w, 404, "Bot not found.")
		return
	}
	b.conversation(w, r, id)
}
