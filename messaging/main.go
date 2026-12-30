package main

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
	"unicode/utf8"

	_ "github.com/lib/pq"
)

//go:embed schema.sql
var schema string

type service struct {
	db           *sql.DB
	secret       string
	bots         map[string]botInfo
	catalogReady atomic.Bool
}

func (s *service) migrate() error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec("SELECT pg_advisory_xact_lock(49182304)"); err != nil {
		return err
	}
	var installed bool
	if err = tx.QueryRow("SELECT to_regclass('chat_dialog') IS NOT NULL").Scan(&installed); err != nil {
		return err
	}
	if !installed {
		if _, err = tx.Exec(schema); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func main() {
	db, err := sql.Open("postgres", os.Getenv("DATABASE_URL"))
	if err != nil {
		log.Fatal(err)
	}
	db.SetMaxOpenConns(20)
	s := &service{db: db, secret: os.Getenv("WORKER_TOKEN")}
	if s.secret == "" {
		log.Fatal("WORKER_TOKEN required")
	}
	if err = s.migrate(); err != nil {
		log.Fatal(err)
	}
	// A bot outage must not prevent personal chats from starting.
	go func() {
		for {
			err := s.loadBots()
			if err == nil {
				err = s.importHistory("/legacy")
			}
			if err == nil {
				s.catalogReady.Store(true)
				return
			}
			log.Printf("loading bot conversations: %v", err)
			time.Sleep(3 * time.Second)
		}
	}()
	go s.publishLoop()
	server := http.Server{Addr: ":8080", Handler: s, ReadTimeout: 10 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: 60 * time.Second}
	log.Fatal(server.ListenAndServe())
}

type problem struct {
	code    int
	message string
}

func (p problem) Error() string { return p.message }

var missing = problem{404, "Conversation not found."}
var conflict = problem{409, "This request ID was already used for a different message."}

func (s *service) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "private, no-store")
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	status, data, err := s.handle(r)
	if err != nil {
		var p problem
		switch {
		case errors.As(err, &p):
		case errors.Is(err, sql.ErrNoRows):
			p = missing
		default:
			log.Printf("messaging %s: %v", r.URL.Path, err)
			p = problem{500, "Could not process message."}
		}
		status, data = p.code, map[string]string{"message": p.message}
	}
	w.WriteHeader(status)
	if data != nil {
		json.NewEncoder(w).Encode(data)
	}
}

func (s *service) handle(r *http.Request) (int, any, error) {
	if strings.HasPrefix(r.URL.Path, "/internal/") {
		return s.internal(r)
	}
	user, err := strconv.ParseInt(r.Header.Get("X-User-Id"), 10, 32)
	if err != nil || user <= 0 {
		return 0, nil, problem{401, "Log in to chat."}
	}
	var before int64
	if r.URL.Query().Has("before") {
		before, err = strconv.ParseInt(r.URL.Query().Get("before"), 10, 32)
		if err != nil || before <= 0 || r.Method != "GET" {
			return 0, nil, problem{400, "Invalid message cursor."}
		}
	}
	switch r.URL.Path {
	case "/api/messages":
		return s.personal(r, user, before)
	case "/api/bot/messages", "/api/bot/conversations":
		if !s.catalogReady.Load() {
			return 0, nil, problem{503, "Bot conversations are starting."}
		}
		id := r.URL.Query().Get("bot")
		if id == "" || id == "1" {
			id = "claude"
			if os.Getenv("BOT_PROVIDER") == "ollama" {
				id = "gemma"
			}
		}
		bot, ok := s.bots[id]
		if !ok {
			return 0, nil, problem{404, "Bot not found."}
		}
		if r.URL.Path == "/api/bot/conversations" {
			return s.dialogs(r, user, bot)
		}
		return s.botMessages(r, user, bot, before)
	}
	return 0, nil, missing
}

func decode(r *http.Request, v any) error {
	if strings.TrimSpace(strings.Split(r.Header.Get("Content-Type"), ";")[0]) != "application/json" {
		return problem{415, "Expected JSON."}
	}
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if dec.Decode(v) != nil || dec.Decode(new(any)) != io.EOF {
		return problem{400, "Invalid request."}
	}
	return nil
}

type input struct {
	Text      string `json:"text"`
	Recipient int64  `json:"recipientId"`
	Provider  string `json:"provider"`
	Retry     int64  `json:"retry"`
	Attempt   int    `json:"attempt"`
}

func submission(r *http.Request) (input, string, error) {
	var in input
	key := r.Header.Get("Idempotency-Key")
	if len(key) < 1 || len(key) > 128 {
		return in, key, problem{400, "Idempotency-Key required (1–128 characters)."}
	}
	if err := decode(r, &in); err != nil {
		return in, key, err
	}
	in.Text = strings.TrimSpace(in.Text)
	if in.Retry == 0 && (in.Text == "" || utf8.RuneCountInString(in.Text) > 2000 || strings.ContainsRune(in.Text, 0)) {
		return in, key, problem{400, "Enter a message of up to 2000 characters."}
	}
	return in, key, nil
}

func notify(tx *sql.Tx, id, user, peer int64) error {
	payload := fmt.Sprintf(`{"id":%d,"senderId":%d,"recipientId":%d}`, id, user, peer)
	_, err := tx.Exec("SELECT pg_notify('social_messages',$1)", payload)
	return err
}

type personalMessage struct {
	ID        int64     `json:"id"`
	Sender    int64     `json:"senderId"`
	Recipient int64     `json:"recipientId"`
	Text      string    `json:"text"`
	Created   time.Time `json:"createdAt"`
}

const personalFields = "id,sender_id,recipient_id,text,created_at AT TIME ZONE 'UTC'"

func (s *service) personal(r *http.Request, user, before int64) (int, any, error) {
	ctx := r.Context()
	if r.Method == "POST" {
		in, key, err := submission(r)
		if err != nil {
			return 0, nil, err
		}
		if in.Recipient <= 0 || in.Recipient == user || in.Retry != 0 {
			return 0, nil, problem{400, "Choose another user."}
		}
		tx, err := s.db.BeginTx(ctx, nil)
		if err != nil {
			return 0, nil, err
		}
		defer tx.Rollback()
		if err = peerExists(ctx, tx, in.Recipient); err != nil {
			return 0, nil, err
		}
		var m personalMessage
		err = tx.QueryRow(`INSERT INTO chat_message(sender_id,recipient_id,text,created_at,client_key)
  VALUES($1,$2,$3,now() AT TIME ZONE 'UTC',$4) ON CONFLICT(sender_id,client_key) DO NOTHING RETURNING `+personalFields, user, in.Recipient, in.Text, key).Scan(&m.ID, &m.Sender, &m.Recipient, &m.Text, &m.Created)
		if errors.Is(err, sql.ErrNoRows) {
			err = tx.QueryRow("SELECT "+personalFields+" FROM chat_message WHERE sender_id=$1 AND client_key=$2 AND dialog_id IS NULL", user, key).Scan(&m.ID, &m.Sender, &m.Recipient, &m.Text, &m.Created)
			if errors.Is(err, sql.ErrNoRows) || err == nil && (m.Text != in.Text || m.Recipient != in.Recipient) {
				return 0, nil, conflict
			}
			return 200, m, err
		}
		if err != nil {
			return 0, nil, err
		}
		if err = notify(tx, m.ID, user, in.Recipient); err != nil {
			return 0, nil, err
		}
		return 201, m, tx.Commit()
	}
	if r.Method != "GET" {
		return 0, nil, methodError
	}
	var rows *sql.Rows
	var err error
	if r.URL.Query().Has("peerId") {
		peer, e := strconv.ParseInt(r.URL.Query().Get("peerId"), 10, 32)
		if e != nil || peer <= 0 || peer == user {
			return 0, nil, missing
		}
		if err = peerExists(ctx, s.db, peer); err != nil {
			return 0, nil, err
		}
		rows, err = s.db.QueryContext(ctx, "SELECT "+personalFields+` FROM chat_message WHERE
   ((sender_id=$1 AND recipient_id=$2) OR (recipient_id=$1 AND sender_id=$2))
   AND ($3::int=0 OR id<$3) ORDER BY id DESC LIMIT 50`, user, peer, before)
	} else {
		rows, err = s.db.QueryContext(ctx, "SELECT "+personalFields+` FROM chat_message WHERE id IN
   (SELECT max(id) FROM chat_message WHERE dialog_id IS NULL AND (sender_id=$1 OR recipient_id=$1)
    GROUP BY CASE WHEN sender_id=$1 THEN recipient_id ELSE sender_id END) ORDER BY id DESC`, user)
	}
	if err != nil {
		return 0, nil, err
	}
	defer rows.Close()
	items := []personalMessage{}
	for rows.Next() {
		var m personalMessage
		if err = rows.Scan(&m.ID, &m.Sender, &m.Recipient, &m.Text, &m.Created); err != nil {
			return 0, nil, err
		}
		items = append(items, m)
	}
	if r.URL.Query().Has("peerId") {
		slices.Reverse(items)
	}
	return 200, items, rows.Err()
}

var methodError = problem{405, "Unsupported method."}

func peerExists(ctx context.Context, q interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}, id int64) error {
	var n int
	return q.QueryRowContext(ctx, `SELECT 1 FROM "user" WHERE id=$1`, id).Scan(&n)
}
