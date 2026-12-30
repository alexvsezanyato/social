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

type fakeProvider func(context.Context, []Message) (string, error)

func (f fakeProvider) Reply(c context.Context, m []Message) (string, error) { return f(c, m) }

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

func TestWorkerRedelivery(t *testing.T) {
	calls, claims := 0, 0
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer test" {
			t.Error("missing auth")
		}
		if r.URL.Path == "/claim" {
			claims++
			if claims == 1 {
				json.NewEncoder(w).Encode(claim{Bot: "a", Provider: "ollama", Token: "lease", Messages: []Message{{Text: "Hi"}}})
				return
			}
		} else {
			var got result
			if json.NewDecoder(r.Body).Decode(&got) != nil || got.MessageID != 1 || got.Text != "Hello" || got.Token != "lease" {
				t.Error(got)
			}
		}
		w.WriteHeader(204)
	}))
	defer api.Close()
	c := testCatalog(t, `[{"id":"a","provider":"ollama","name":"A"}]`)
	c.bots["a"].provider = fakeProvider(func(ctx context.Context, m []Message) (string, error) {
		calls++
		if len(m) != 1 || m[0].Text != "Hi" {
			t.Error(m)
		}
		return "Hello", nil
	})
	w := worker{c, api.URL + "/", "test", api.Client()}
	for i := 0; i < 2; i++ {
		if err := w.process(job{1, 1}); err != nil {
			t.Fatal(err)
		}
	}
	if calls != 1 {
		t.Fatal(calls)
	}
}
