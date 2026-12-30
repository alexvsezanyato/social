package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func testCatalog(t *testing.T, config string) *Catalog {
	t.Helper()
	c, err := loadCatalog(strings.NewReader(config))
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func TestOllamaConversation(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/chat" || r.Method != "POST" || r.Header.Get("x-api-key") != "" || r.Header.Get("Authorization") != "" {
			t.Error("wrong endpoint or leaked credentials")
		}
		var input struct {
			Model    string
			Stream   *bool
			Messages []turn
		}
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			t.Error(err)
		}
		if input.Model != "test-local" || input.Stream == nil || *input.Stream || len(input.Messages) != 1 || input.Messages[0] != (turn{"user", "Hello"}) {
			t.Errorf("unexpected input: %+v", input)
		}
		w.Write([]byte(`{"message":{"role":"assistant","content":"Local answer"},"done":true}`))
	}))
	defer upstream.Close()

	t.Setenv("ANTHROPIC_API_KEY", "not-for-ollama")
	t.Setenv("ANTHROPIC_MODEL", "cloud-only")
	t.Setenv("BOT_PROVIDER", "ollama")

	t.Setenv("OLLAMA_BASE_URL", upstream.URL+"/")
	catalog := testCatalog(t, `[{"id":"gemma","name":"Gemma","provider":"ollama","model":"test-local"},{"id":"claude","name":"Claude","provider":"anthropic"}]`)
	b := catalog.bots["gemma"]
	r := catalog.generate(job{}, claim{Bot: b.ID, Provider: b.Kind, Messages: []Message{{Role: "user", Text: "Hello"}}})
	if r.Text != "Local answer" || catalog.bots["claude"].Model != "cloud-only" {
		t.Fatal(r)
	}
	if catalog.generate(job{}, claim{Bot: "claude", Provider: "ollama"}).Error == "" {
		t.Fatal("provider mismatch")
	}
}

func TestOllamaErrors(t *testing.T) {
	t.Setenv("BOT_PROVIDER", "ollama")
	t.Setenv("ANTHROPIC_API_KEY", "")
	for status, expected := range map[int]string{404: "not installed", 429: "Too many", 500: "Could not", 200: "Could not"} {
		s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(status)
			w.Write([]byte(`{"done":false,"message":{"role":"assistant","content":"incomplete"}}`))
		}))
		t.Setenv("OLLAMA_BASE_URL", s.URL)
		b := testCatalog(t, `[{"id":"gemma","name":"Gemma","provider":"ollama"}]`).bots["gemma"]
		r := (&Catalog{bots: map[string]*Bot{"gemma": b}}).generate(job{}, claim{Bot: "gemma", Provider: "ollama"})
		s.Close()
		if b.Model != "gemma3:1b" || r.Text != "" || !strings.Contains(r.Error, expected) {
			t.Fatal(status, r)
		}
	}
}
