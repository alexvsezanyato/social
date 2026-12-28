package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func testCatalog(t *testing.T, dir, config string) *Catalog {
	t.Helper()
	c, err := loadCatalog(dir, strings.NewReader(config))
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
	dir := t.TempDir()
	t.Setenv("ANTHROPIC_API_KEY", "not-for-ollama")
	t.Setenv("ANTHROPIC_MODEL", "cloud-only")
	t.Setenv("BOT_PROVIDER", "ollama")

	t.Setenv("OLLAMA_BASE_URL", upstream.URL+"/")
	catalog := testCatalog(t, dir, `[{"id":"gemma","name":"Gemma","provider":"ollama","model":"test-local"},{"id":"claude","name":"Claude","provider":"anthropic"}]`)
	b := catalog.bots["gemma"]
	w := call(b, "1", `{"text":"Hello","provider":"ollama"}`)
	if w.Code != 200 || !strings.Contains(w.Body.String(), "Local answer") {
		t.Fatal(w.Body.String())
	}
	cloud := catalog.bots["claude"]
	if cloud.Model != "cloud-only" || strings.Contains(call(cloud, "1", "").Body.String(), "Local answer") {
		t.Fatal("provider histories mixed")
	}
	if call(cloud, "1", `{"text":"private","provider":"ollama"}`).Code != 409 {
		t.Fatal("stale tab sent to another provider")
	}
	if !strings.Contains(call(b, "1", "").Body.String(), "Local answer") {
		t.Fatal("lost local history")
	}
}

func TestOllamaErrors(t *testing.T) {
	t.Setenv("BOT_PROVIDER", "ollama")
	t.Setenv("ANTHROPIC_API_KEY", "")
	for status, expected := range map[int]int{404: 422, 429: 429, 500: 502, 200: 502} {
		s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(status)
			w.Write([]byte(`{"done":false,"message":{"role":"assistant","content":"incomplete"}}`))
		}))
		t.Setenv("OLLAMA_BASE_URL", s.URL)
		b := testCatalog(t, t.TempDir(), `[{"id":"gemma","name":"Gemma","provider":"ollama"}]`).bots["gemma"]
		w := call(b, "1", `{"text":"Hi"}`)
		s.Close()
		if b.Model != "gemma3:1b" || w.Code != expected || strings.Contains(w.Body.String(), "incomplete") {
			t.Fatalf("status %d: %d %s", status, w.Code, w.Body.String())
		}
	}
}
