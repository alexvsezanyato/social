package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"time"
)

func (s *service) importHistory(dir string) error {
	files, err := os.ReadDir(dir)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, b := range s.bots {
		prefix := b.Provider + "_" + b.ID + "_"
		legacy := prefix
		if prefix == "ollama_gemma_" {
			legacy = "ollama-"
		} else if prefix == "anthropic_claude_" {
			legacy = ""
		}
		re := regexp.MustCompile(`^(?:dialog_` + regexp.QuoteMeta(prefix) + `([0-9]+)_([a-f0-9]{32})|` + regexp.QuoteMeta(legacy) + `([0-9]+))\.json$`)
		for _, f := range files {
			m := re.FindStringSubmatch(f.Name())
			if m == nil {
				continue
			}
			// Old test files can use arbitrary int64 IDs. Account IDs are PostgreSQL INT.
			user, err := strconv.ParseInt(m[1]+m[3], 10, 32)
			if err != nil || user <= 0 {
				continue
			}
			key := m[2]
			if key == "" {
				key = "legacy"
			}
			if err = s.importDialog(filepath.Join(dir, f.Name()), int(user), b, key); err != nil {
				return err
			}
		}
	}
	return nil
}
func (s *service) importDialog(path string, user int, b botInfo, key string) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var id int64
	err = tx.QueryRow(`INSERT INTO chat_dialog(owner_id,provider,bot,dialog_key,title)
 SELECT id,$2,$3,$4,$5 FROM "user" WHERE id=$1 ON CONFLICT DO NOTHING RETURNING id`, user, b.Provider, b.ID, key, b.Name).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	var old struct {
		Title     string
		UpdatedAt time.Time
		Messages  []message
	}
	if err = json.Unmarshal(data, &old); err != nil {
		if err = json.Unmarshal(data, &old.Messages); err != nil {
			return err
		}
	}
	if old.Title == "" {
		old.Title = b.Name
	}
	for _, m := range old.Messages {
		var sender, recipient any
		switch m.Role {
		case "user":
			sender = user
		case "assistant":
			recipient = user
		default:
			return errors.New("invalid legacy message role")
		}
		if _, err = tx.Exec("INSERT INTO chat_message(sender_id,recipient_id,dialog_id,text,created_at) VALUES($1,$2,$3,$4,$5)", sender, recipient, id, m.Text, m.Created.UTC()); err != nil {
			return err
		}
		if old.UpdatedAt.Before(m.Created) {
			old.UpdatedAt = m.Created
		}
	}
	if _, err = tx.Exec("UPDATE chat_dialog SET title=$2,updated_at=$3 WHERE id=$1", id, old.Title, old.UpdatedAt); err != nil {
		return err
	}
	return tx.Commit()
}
