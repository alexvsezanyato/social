package main

import (
	"encoding/json"
	"io"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"
)

func TestNearestRank(t *testing.T) {
	var samples []time.Duration
	if percentile(samples, 99) != 0 {
		t.Fatal("empty series")
	}
	for i := 1; i <= 100; i++ {
		samples = append(samples, time.Duration(i)*time.Millisecond)
	}
	for _, p := range []int{50, 95, 99} {
		if percentile(samples, p) != float64(p) {
			t.Fatal(p)
		}
	}
}

func TestThresholds(t *testing.T) {
	for _, test := range []struct {
		s      stage
		reason string
	}{
		{stage{P95ms: 1000, ErrorPct: 1}, ""},
		{stage{Skipped: 1}, "generator capacity"},
		{stage{P95ms: 1001}, "HTTP p95"},
		{stage{ErrorPct: 1.1}, "HTTP errors"},
		{stage{SSEClosed: 1}, "SSE closed"},
		{stage{Pipeline: &pipeline{Queued: 30, Processing: 1}}, "bot backlog"},
		{stage{Pipeline: &pipeline{Done: 2, Replies: 1}}, "bot failure"},
	} {
		why := test.s.violations()
		if test.reason == "" && len(why) > 0 || test.reason != "" && !slices.Contains(why, test.reason) {
			t.Errorf("want %q got %v", test.reason, why)
		}
	}
}

type transport func(*http.Request) (*http.Response, error)

func (f transport) RoundTrip(req *http.Request) (*http.Response, error) { return f(req) }

func TestAddressing(t *testing.T) {
	for _, name := range []string{"chat", "history", "direct", "bot"} {
		t.Run(name, func(t *testing.T) {
			c := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
				if name == "direct" || name == "bot" {
					if r.Host != "messaging:8080" || r.Header.Get("X-User-Id") != "17" {
						t.Fatal("incorrect sender")
					}
				} else if r.Host != "nginx" || r.Header.Get("X-User-Id") != "" {
					t.Fatal("gateway must use the session")
				}
				if name == "history" {
					if r.URL.Query().Get("peerId") != "23" {
						t.Fatal("incorrect history")
					}
				} else {
					if r.Header.Get("Idempotency-Key") != "load-1" {
						t.Fatal("missing submission key")
					}
					var payload struct {
						Recipient int `json:"recipientId"`
						Provider  string
					}
					if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
						t.Fatal(err)
					}
					if name == "bot" {
						if payload.Provider != "ollama" || r.URL.Query().Get("bot") != "gemma" {
							t.Fatal("wrong bot")
						}
					} else if payload.Recipient != 23 {
						t.Fatal("incorrect recipient")
					}
				}
				return &http.Response{StatusCode: 409, Body: io.NopCloser(strings.NewReader(""))}, nil
			})}
			if code := send([]user{{17, c}, {23, c}}, name, 1); code != "409" {
				t.Fatal("lost error status")
			}
		})
	}
}
