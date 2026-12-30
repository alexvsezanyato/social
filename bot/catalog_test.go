package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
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
	dir := t.TempDir()
	t.Setenv("ANTHROPIC_API_KEY", "")
	t.Setenv("BOT_PROVIDER", "ollama")
	c := testCatalog(t, dir, `[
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
	if c.bots["gemma"].slots != c.bots["translator"].slots {
		t.Fatal("local concurrency must be shared")
	}
	if request(c, "1", "/api/bot/messages?bot=missing", "").Code != 404 {
		t.Fatal("unknown bot")
	}
	for _, file := range []string{"1.json", "ollama-1.json"} {
		if err := save(filepath.Join(dir, file), []Message{{Role: "assistant", Text: file}}); err != nil {
			t.Fatal(err)
		}
	}
	for id, file := range map[string]string{"1": "ollama-1.json", "gemma": "ollama-1.json", "claude": "1.json"} {
		w := request(c, "1", "/api/bot/messages?bot="+id, "")
		if !strings.Contains(w.Body.String(), `"text":"`+file+`"`) {
			t.Fatal(w.Body.String())
		}
	}
	c.bots["translator"].provider = fakeProvider(func(ctx context.Context, m []Message) (string, error) {
		if len(m) != 1 {
			t.Fatal("unexpected context")
		}
		return "translated", nil
	})
	path := "/api/bot/messages?bot="
	if request(c, "1", path+"translator", `{"text":"Hi"}`).Code != 200 {
		t.Fatal("send failed")
	}
	for _, id := range []string{"gemma", "translator", "claude"} {
		for _, user := range []string{"1", "2"} {
			data := request(c, user, path+id, "").Body.String()
			if strings.Contains(data, "translated") != (user == "1" && id == "translator") {
				t.Fatal("history mixed")
			}
		}
	}
}

func TestCatalogValidation(t *testing.T) {
	for _, config := range []string{`[{"id":"../a","name":"A","provider":"ollama"}]`, `[{"id":"x","name":"A","provider":"ollama"},{"id":"x","name":"B","provider":"anthropic"}]`, `[{"id":"a","name":"X","provider":"other"}]`} {
		if _, err := loadCatalog(t.TempDir(), strings.NewReader(config)); err == nil {
			t.Fatal("accepted invalid config")
		}
	}
	f, err := os.Open("config/bots.json")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if _, err = loadCatalog(t.TempDir(), f); err != nil {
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

func TestNamedDialogContextAfterRenameAndRestart(t *testing.T) {
	dir := t.TempDir()
	const config = `[{"id":"gemma","name":"Gemma","provider":"ollama"}]`
	c := testCatalog(t, dir, config)
	create := func() string {
		t.Helper()
		w := request(c, "1", "/api/bot/conversations?bot=gemma", "{}")
		var d Conversation
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &d) != nil || d.ID == "" {
			t.Fatal(w.Body.String())
		}
		return d.ID
	}
	send := func(id, text string) {
		t.Helper()
		body, _ := json.Marshal(map[string]string{"text": text})
		w := request(c, "1", "/api/bot/messages?bot=gemma&conversation="+id, string(body))
		if w.Code != 200 {
			t.Fatal(w.Body.String())
		}
	}
	first, second := create(), create()
	c.bots["gemma"].provider = fakeProvider(func(_ context.Context, ms []Message) (string, error) {
		return "Noted", nil
	})
	send(first, "My cat is Barsik")
	for i := 0; i < 12; i++ {
		send(first, "Another turn")
	}
	send(second, "My cat is Felix")

	r := httptest.NewRequest(http.MethodPatch, "/api/bot/conversations?bot=gemma",
		strings.NewReader(`{"id":"`+first+`","title":"Cats"}`))
	r.Header.Set("X-User-Id", "1")
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	c.ServeHTTP(w, r)
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}

	c = testCatalog(t, dir, config)
	for _, tc := range []struct {
		id, original string
		length       int
	}{{first, "My cat is Barsik", 27}, {second, "My cat is Felix", 3}} {
		c.bots["gemma"].provider = fakeProvider(func(_ context.Context, ms []Message) (string, error) {
			if len(ms) != tc.length || ms[0].Text != tc.original || ms[1].Text != "Noted" || ms[len(ms)-1].Text != "Which cat?" {
				t.Fatalf("wrong context for %s: %v", tc.id, ms)
			}
			return "OK", nil
		})
		send(tc.id, "Which cat?")
	}
}
