package main

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"
)

type botInfo struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Provider   string `json:"provider"`
	Model      string `json:"model"`
	Configured bool   `json:"configured"`
}

func (s *service) loadBots() error {
	client := http.Client{Timeout: 5 * time.Second}
	resp, err := client.Get("http://bot:8080/internal/bots")
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("catalog status %d", resp.StatusCode)
	}
	var list []botInfo
	if err = json.NewDecoder(resp.Body).Decode(&list); err != nil {
		return err
	}
	s.bots = map[string]botInfo{}
	for _, b := range list {
		s.bots[b.ID] = b
	}
	return nil
}

func randomKey() string {
	var buf [16]byte
	if _, err := rand.Read(buf[:]); err != nil {
		panic(err)
	}
	return hex.EncodeToString(buf[:])
}

type dialog struct {
	ID      string    `json:"id"`
	Title   string    `json:"title"`
	Updated time.Time `json:"updatedAt"`
	Preview string    `json:"preview,omitempty"`
}

func createDialog(tx *sql.Tx, user int64, b botInfo, d *dialog) (int64, error) {
	var count int
	if err := tx.QueryRow("SELECT count(*) FROM chat_dialog WHERE owner_id=$1 AND provider=$2 AND bot=$3", user, b.Provider, b.ID).Scan(&count); err != nil {
		return 0, err
	}
	if count >= 30 {
		return 0, problem{409, "You can create up to 30 conversations with this bot."}
	}
	d.Title = fmt.Sprintf("New conversation %d", count+1)
	var id int64
	err := tx.QueryRow(`INSERT INTO chat_dialog(owner_id,provider,bot,dialog_key,title) VALUES($1,$2,$3,$4,$5) RETURNING id,updated_at`, user, b.Provider, b.ID, d.ID, d.Title).Scan(&id, &d.Updated)
	return id, err
}

const scope = "owner_id=$1 AND provider=$2 AND bot=$3 AND dialog_key=$4"

func (s *service) dialogs(r *http.Request, user int64, b botInfo) (int, any, error) {
	ctx := r.Context()
	switch r.Method {
	case "GET":
		rows, err := s.db.QueryContext(ctx, `SELECT dialog_key,title,updated_at,coalesce((SELECT left(text,100) FROM chat_message WHERE dialog_id=d.id ORDER BY id DESC LIMIT 1),'') FROM chat_dialog d WHERE owner_id=$1 AND provider=$2 AND bot=$3 ORDER BY updated_at DESC`, user, b.Provider, b.ID)
		if err != nil {
			return 0, nil, err
		}
		defer rows.Close()
		items := []dialog{}
		for rows.Next() {
			var d dialog
			if err = rows.Scan(&d.ID, &d.Title, &d.Updated, &d.Preview); err != nil {
				return 0, nil, err
			}
			items = append(items, d)
		}
		return 200, items, rows.Err()
	case "POST":
		if err := decode(r, &struct{}{}); err != nil {
			return 0, nil, err
		}
		tx, err := s.db.BeginTx(ctx, nil)
		if err != nil {
			return 0, nil, err
		}
		defer tx.Rollback()
		if _, err = tx.Exec("SELECT pg_advisory_xact_lock(714,$1)", user); err != nil {
			return 0, nil, err
		}
		d := dialog{ID: randomKey()}
		if _, err = createDialog(tx, user, b, &d); err != nil {
			return 0, nil, err
		}
		return 201, d, tx.Commit()
	case "PATCH":
		var in struct{ ID, Title string }
		if err := decode(r, &in); err != nil {
			return 0, nil, err
		}
		title := strings.TrimSpace(in.Title)
		if title == "" || utf8.RuneCountInString(title) > 80 || strings.ContainsRune(title, 0) {
			return 0, nil, problem{400, "Enter a title of up to 80 characters."}
		}
		d := dialog{ID: in.ID, Title: title}
		err := s.db.QueryRowContext(ctx, "UPDATE chat_dialog SET title=$5 WHERE "+scope+" RETURNING updated_at", user, b.Provider, b.ID, d.ID, title).Scan(&d.Updated)
		return 200, d, err
	}
	return 0, nil, methodError
}

type message struct {
	ID      int64     `json:"id"`
	Role    string    `json:"role"`
	Text    string    `json:"text"`
	Created time.Time `json:"createdAt"`
	Status  string    `json:"status,omitempty"`
	Error   string    `json:"error,omitempty"`
	Attempt int       `json:"attempt,omitempty"`
}
type conversation struct {
	botInfo
	Key      string    `json:"conversationId"`
	Title    string    `json:"title"`
	Messages []message `json:"messages"`
}

// through bounds provider context. The transcript itself is never truncated.
func history(tx *sql.Tx, id, before, through int64) ([]message, error) {
	limit := 50
	if through != 0 {
		limit = 101
	}
	rows, err := tx.Query(`SELECT * FROM (
 SELECT m.id,CASE WHEN sender_id IS NULL THEN 'assistant' ELSE 'user' END,m.text,
 created_at AT TIME ZONE 'UTC',coalesce(g.status,''),coalesce(g.error,''),coalesce(g.attempt,0)
 FROM chat_message m LEFT JOIN chat_generation g ON g.message_id=m.id
 WHERE m.dialog_id=$1 AND ($2::int=0 OR m.id<$2)
 AND ($3::int=0 OR (m.id<=$3 AND g.status IS DISTINCT FROM 'failed'))
 ORDER BY m.id DESC LIMIT $4) page ORDER BY id`, id, before, through, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []message{}
	for rows.Next() {
		var m message
		if err = rows.Scan(&m.ID, &m.Role, &m.Text, &m.Created, &m.Status, &m.Error, &m.Attempt); err != nil {
			return nil, err
		}
		items = append(items, m)
	}
	return items, rows.Err()
}

func (s *service) botMessages(r *http.Request, user int64, b botInfo, before int64) (int, any, error) {
	key := r.URL.Query().Get("conversation")
	if key == "" {
		key = "legacy"
	}
	c := conversation{botInfo: b, Key: key, Messages: []message{}}
	var in input
	var clientKey string
	var err error
	switch r.Method {
	case "POST":
		in, clientKey, err = submission(r)
		if err != nil {
			return 0, nil, err
		}
		if !b.Configured {
			return 0, nil, problem{503, "Bot is not configured."}
		}
		if in.Provider != b.Provider {
			return 0, nil, problem{409, "Bot provider changed. Reload this chat."}
		}
		if in.Recipient != 0 || in.Retry != 0 && (in.Text != "" || in.Attempt <= 0) {
			return 0, nil, problem{400, "Invalid request."}
		}
	case "GET":
	default:
		return 0, nil, methodError
	}
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		return 0, nil, err
	}
	defer tx.Rollback()
	if r.Method == "POST" {
		if _, err = tx.Exec("SELECT pg_advisory_xact_lock(714,$1)", user); err != nil {
			return 0, nil, err
		}
	}
	var id int64
	err = tx.QueryRow("SELECT id,title FROM chat_dialog WHERE "+scope, user, b.Provider, b.ID, key).Scan(&id, &c.Title)
	if errors.Is(err, sql.ErrNoRows) && key == "legacy" {
		if r.Method == "GET" {
			return 200, c, nil
		}
		d := dialog{ID: key}
		id, err = createDialog(tx, user, b, &d)
		c.Title = d.Title
	}
	if err != nil {
		return 0, nil, err
	}
	status := 200
	if r.Method == "POST" {
		created, err := enqueue(tx, user, id, clientKey, in)
		if err != nil {
			return 0, nil, err
		}
		if created {
			status = 201
		}
	}
	c.Messages, err = history(tx, id, before, 0)
	if err != nil {
		return 0, nil, err
	}
	return status, c, tx.Commit()
}

func enqueue(tx *sql.Tx, user, id int64, key string, in input) (bool, error) {
	mid, attempt := in.Retry, 1
	if mid == 0 {
		var same bool
		err := tx.QueryRow(`SELECT dialog_id IS NOT DISTINCT FROM $3 AND text=$4 FROM chat_message WHERE sender_id=$1 AND client_key=$2`, user, key, id, in.Text).Scan(&same)
		if err == nil {
			if same {
				return false, nil
			}
			return false, conflict
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return false, err
		}
	}
	var active bool
	if err := tx.QueryRow("SELECT EXISTS(SELECT FROM chat_generation WHERE dialog_id=$1 AND status IN ('queued','processing'))", id).Scan(&active); err != nil {
		return false, err
	}
	if mid != 0 {
		var old int
		var eligible bool
		if err := tx.QueryRow(`SELECT attempt,status='failed' AND message_id=(SELECT max(id) FROM chat_message WHERE dialog_id=$1)
 FROM chat_generation WHERE dialog_id=$1 AND message_id=$2 FOR UPDATE`, id, mid).Scan(&old, &eligible); err != nil {
			return false, err
		}
		if old > in.Attempt {
			return false, nil
		}
		if !eligible || old != in.Attempt || active {
			return false, problem{409, "Cannot retry this message."}
		}
		attempt = old + 1
		if _, err := tx.Exec("UPDATE chat_generation SET status='queued',attempt=$2,error=NULL WHERE message_id=$1", mid, attempt); err != nil {
			return false, err
		}
	} else {
		if active {
			return false, problem{409, "Please wait for the previous reply."}
		}
		err := tx.QueryRow(`INSERT INTO chat_message(sender_id,dialog_id,text,created_at,client_key) VALUES($1,$2,$3,now() AT TIME ZONE 'UTC',$4)
 ON CONFLICT(sender_id,client_key) DO NOTHING RETURNING id`, user, id, in.Text, key).Scan(&mid)
		if errors.Is(err, sql.ErrNoRows) {
			return false, conflict
		}
		if err != nil {
			return false, err
		}
		if _, err = tx.Exec("INSERT INTO chat_generation(message_id,dialog_id) VALUES($1,$2)", mid, id); err != nil {
			return false, err
		}
	}
	if _, err := tx.Exec("INSERT INTO chat_outbox VALUES($1,$2)", mid, attempt); err != nil {
		return false, err
	}
	return true, touch(tx, id, mid, user)
}
func touch(tx *sql.Tx, id, mid, user int64) error {
	if _, err := tx.Exec("UPDATE chat_dialog SET updated_at=clock_timestamp() WHERE id=$1", id); err != nil {
		return err
	}
	return notify(tx, mid, user, 0)
}
