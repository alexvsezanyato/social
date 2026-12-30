package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"

	"strings"
	"testing"
)

func request(c *Catalog, user, url, body string) *httptest.ResponseRecorder {
	method := "GET"
	if body != "" {
		method = "POST"
	}
	r := httptest.NewRequest(method, url, strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("X-User-Id", user)
	w := httptest.NewRecorder()
	c.ServeHTTP(w, r)
	return w
}

func TestCatalogIsolation(t *testing.T) {

	t.Setenv("ANTHROPIC_API_KEY", "")
	t.Setenv("BOT_PROVIDER", "ollama")
	c := testCatalog(t, `[
        {"id":"gemma","name":"Gemma","provider":"ollama"},
        {"id":"translator","name":"Translator","provider":"ollama","system":"SECRET"},
        {"id":"claude","name":"Claude","provider":"anthropic"}
    ]`)
	if request(c, "", "/api/bots", "").Code != 401 {
		t.Fatal("guest access")
	}
	list := request(c, "1", "/api/bots", "")
	var bots []BotInfo
	if list.Code != 200 || strings.Contains(list.Body.String(), "SECRET") || json.Unmarshal(list.Body.Bytes(), &bots) != nil || len(bots) != 3 || bots[2].Configured || bots[1].Name != "Translator" {
		t.Fatal(list.Body.String())
	}
}
func TestCatalogValidation(t *testing.T) {
	for _, config := range []string{`[{"id":"../a","name":"A","provider":"ollama"}]`, `[{"id":"x","name":"A","provider":"ollama"},{"id":"x","name":"B","provider":"anthropic"}]`, `[{"id":"a","name":"X","provider":"other"}]`} {
		if _, err := loadCatalog(strings.NewReader(config)); err == nil {
			t.Fatal("accepted invalid config")
		}
	}
	f, err := os.Open("config/bots.json")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if _, err = loadCatalog(f); err != nil {
		t.Fatal(err)
	}
}

func TestSystemInstructions(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			System   string
			Messages []turn
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Error(err)
		}
		if r.URL.Path == "/api/chat" {
			if len(body.Messages) != 2 || body.Messages[0] != (turn{"system", "Translate"}) {
				t.Error(body)
			}
			w.Write([]byte(`{"message":{"role":"assistant","content":"Hi"},"done":true}`))
		} else {
			if body.System != "Translate" || len(body.Messages) != 1 {
				t.Error(body)
			}
			w.Write([]byte(`{"content":[{"type":"text","text":"Hi"}]}`))
		}
	}))
	defer upstream.Close()
	for _, provider := range []Provider{
		Ollama{client: upstream.Client(), endpoint: upstream.URL + "/api/chat", system: "Translate"},
		Claude{client: upstream.Client(), endpoint: upstream.URL, system: "Translate"},
	} {
		if _, err := provider.Reply(context.Background(), []Message{{Role: "user", Text: "Hello"}}); err != nil {
			t.Fatal(err)
		}
	}
}
