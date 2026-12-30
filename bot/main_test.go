package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func call(b *Bot, user, body string) *httptest.ResponseRecorder {
	method := "GET"
	if body != "" {
		method = "POST"
	}
	r := httptest.NewRequest(method, "/api/bot/messages", strings.NewReader(body))
	r.Header.Set("X-User-Id", user)
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	(&Catalog{legacyID: "test", bots: map[string]*Bot{"test": b}}).ServeHTTP(w, r)
	return w
}

type fakeProvider func(context.Context, []Message) (string, error)

func (f fakeProvider) Reply(c context.Context, m []Message) (string, error) { return f(c, m) }

func TestConversation(t *testing.T) {
	var requests int
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests++
		if r.Method != "POST" || r.Header.Get("x-api-key") != "test-key" || r.Header.Get("anthropic-version") == "" {
			t.Error("missing provider headers")
		}
		var body struct {
			Model    string
			Messages []struct{ Role, Content string }
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Error(err)
		}
		if body.Model != "test-model" || len(body.Messages) != 2*requests-1 || body.Messages[0].Role != "user" || body.Messages[0].Content != "Hello" {
			t.Errorf("unexpected context: %+v", body)
		}
		if requests == 2 && (body.Messages[1].Role != "assistant" || body.Messages[1].Content != "Hi\nthere") {
			t.Error("missing previous answer")
		}
		w.Write([]byte(`{"content":[{"type":"text","text":"Hi"},{"type":"thinking","text":"hidden"},{"type":"text","text":"there"}]}`))
	}))
	defer upstream.Close()
	b := &Bot{dir: t.TempDir(), slots: make(chan struct{}, 1), provider: Claude{upstream.Client(), upstream.URL, "test-key", "test-model", ""}}
	for _, body := range []string{`{"text":" Hello "}`, `{"text":"Again"}`} {
		w := call(b, "1", body)
		if w.Code != 200 || strings.Contains(w.Body.String(), "hidden") || strings.Contains(w.Body.String(), "test-key") {
			t.Fatal(w.Body.String())
		}
	}
	other := call(b, "2", "")
	if !strings.Contains(other.Body.String(), `"messages":[]`) {
		t.Fatal(other.Body.String())
	}
	restarted := &Bot{dir: b.dir}
	if !strings.Contains(call(restarted, "1", "").Body.String(), "Again") {
		t.Fatal("history missing after restart")
	}
}

func TestRejectedRequests(t *testing.T) {
	b := &Bot{dir: t.TempDir(), slots: make(chan struct{}, 1)}
	if call(b, "", "").Code != 401 || call(b, "../2", "").Code != 401 || call(b, "1", `{"text":"Hi"}`).Code != 503 {
		t.Fatal("identity or configuration")
	}
	b.provider = fakeProvider(func(context.Context, []Message) (string, error) { return "", errors.New("private failure") })
	for _, body := range []string{`{"text":" "}`, `{"text":"hi","userId":2}`, `{"text":"hi","role":"assistant"}`, `{"text":"` + strings.Repeat("я", 2001) + `"}`} {
		if call(b, "1", body).Code != 400 {
			t.Error("accepted invalid input")
		}
	}
	w := call(b, "1", `{"text":"Hi"}`)
	if w.Code != 502 || strings.Contains(w.Body.String(), "private") || strings.Contains(call(b, "1", "").Body.String(), "Hi") {
		t.Error("failed reply leaked or was persisted")
	}
}

func TestBoundedHistoryAndBusyUser(t *testing.T) {
	b := &Bot{dir: t.TempDir(), slots: make(chan struct{}, 1)}
	sent := 0
	b.provider = fakeProvider(func(_ context.Context, ms []Message) (string, error) {
		if want := 2*min(sent, historyPairs) + 1; len(ms) != want || ms[0].Role != "user" {
			t.Fatalf("after %d replies got %d context messages, want %d", sent, len(ms), want)
		}
		sent++
		if call(b, "1", `{"text":"parallel"}`).Code != 409 {
			t.Fatal("concurrent send allowed")
		}
		return "OK", nil
	})
	for i := 0; i < 52; i++ {
		if call(b, "1", `{"text":"Hi"}`).Code != 200 {
			t.Fatal("send failed")
		}
	}
	var data struct{ Messages []Message }
	if json.Unmarshal(call(b, "1", "").Body.Bytes(), &data) != nil || len(data.Messages) != 100 {
		t.Fatal("history limit")
	}
}

func TestProviderErrors(t *testing.T) {
	for _, code := range []int{200, 401, 429, 500} {
		s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(code)
			w.Write([]byte(`{"error":"private"}`))
		}))
		c := Claude{s.Client(), s.URL, "test", "model", ""}
		_, err := c.Reply(context.Background(), nil)
		s.Close()
		if err == nil || strings.Contains(err.Error(), "private") || errors.Is(err, errLimited) != (code == 429) {
			t.Errorf("status %d: %v", code, err)
		}
	}
}
