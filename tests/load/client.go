package main

import (
	"bufio"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"os"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

const gateway = "http://nginx/api/"
const direct = "http://messaging:8080/api/"

type user struct {
	id     int
	client *http.Client
}

func (u user) request(url, body string, key int) string {
	method := "GET"
	if body != "" {
		method = "POST"
	}
	req, err := http.NewRequest(method, url, strings.NewReader(body))
	if err != nil {
		panic(err)
	}
	if strings.HasPrefix(url, direct) {
		req.Header.Set("X-User-Id", strconv.Itoa(u.id))
	}
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	if key > 0 {
		req.Header.Set("Idempotency-Key", "load-"+strconv.Itoa(key))
	}
	res, err := u.client.Do(req)
	if err != nil {
		if os.IsTimeout(err) {
			return "timeout"
		}
		return "network"
	}
	defer res.Body.Close()
	if _, err = io.Copy(io.Discard, res.Body); err != nil {
		return "incomplete"
	}
	return strconv.Itoa(res.StatusCode)
}

func setup(db *sql.DB, count int, timeout time.Duration) ([]user, error) {
	transport := &http.Transport{MaxIdleConns: 512, MaxIdleConnsPerHost: 512, DisableCompression: true, ResponseHeaderTimeout: timeout}
	users := make([]user, count)
	for i := range users {
		jar, _ := cookiejar.New(nil)
		u := user{i + 1, &http.Client{Transport: transport, Timeout: timeout, Jar: jar, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
		if i == 0 {
			deadline := time.Now().Add(45 * time.Second)
			for u.request(direct+"bot/conversations?bot=gemma", "", 0) != "200" || u.request(gateway+"messages", "", 0) != "401" {
				if time.Now().After(deadline) {
					return nil, fmt.Errorf("gateway or messaging not ready")
				}
				time.Sleep(time.Second)
			}
		}
		data := fmt.Sprintf(`{"login":"load%d","password":"load-test","prepeat":"load-test","age":30}`, u.id)
		for _, route := range []string{"auth/register", "auth/login"} {
			if code := u.request(gateway+route, data, 0); code != "204" {
				return nil, fmt.Errorf("%s returned %s for user %d", route, code, u.id)
			}
		}
		if code := u.request(gateway+"messages", "", 0); code != "200" {
			return nil, fmt.Errorf("session check returned %s", code)
		}
		// Migrations may already have populated accounts. Never guess the recipient ID.
		if err := db.QueryRow(`SELECT id FROM "user" WHERE login=$1`, fmt.Sprintf("load%d", i+1)).Scan(&u.id); err != nil {
			return nil, err
		}
		users[i] = u
	}
	return users, nil
}

func send(users []user, scenario string, key int) string {
	u := users[(key-1)%len(users)]
	peer := users[key%len(users)].id
	switch scenario {
	case "bot":
		return u.request(direct+"bot/messages?bot=gemma", `{"text":"Load test","provider":"ollama"}`, key)
	case "history":
		return u.request(gateway+"messages?peerId="+strconv.Itoa(peer), "", 0)
	default:
		base := gateway
		if scenario == "direct" {
			base = direct
		}
		return u.request(base+"messages", fmt.Sprintf(`{"text":"Load test","recipientId":%d}`, peer), key)
	}
}

type streams struct{ events, closed atomic.Int64 }

func (s *streams) listen(ctx context.Context, u user) error {
	req, _ := http.NewRequestWithContext(ctx, "GET", gateway+"events", nil)
	client := *u.client
	client.Timeout = 0
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	if res.StatusCode != 200 {
		res.Body.Close()
		return fmt.Errorf("SSE returned %d", res.StatusCode)
	}
	go func() {
		defer res.Body.Close()
		scanner := bufio.NewScanner(res.Body)
		for scanner.Scan() {
			if scanner.Text() == "event: message:created" {
				s.events.Add(1)
			}
		}
		if ctx.Err() == nil {
			s.closed.Add(1)
		}
	}()
	return nil
}

func mockModel(delay time.Duration) error {
	http.HandleFunc("/api/chat", func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.Copy(io.Discard, r.Body); err != nil {
			return
		}
		time.Sleep(delay)
		json.NewEncoder(w).Encode(map[string]any{"done": true, "message": map[string]string{"role": "assistant", "content": "Test reply"}})
	})
	return http.ListenAndServe(":8080", nil)
}
