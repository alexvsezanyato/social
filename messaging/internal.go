package main

import (
	"database/sql"
	"errors"
	"net/http"
	"strings"
)

type job struct {
	MessageID int64 `json:"messageId"`
	Attempt   int   `json:"attempt"`
}
type result struct {
	job
	Token string `json:"token"`
	Text  string `json:"text"`
	Error string `json:"error"`
}

func (s *service) internal(r *http.Request) (int, any, error) {
	if s.secret == "" || r.Header.Get("Authorization") != "Bearer "+s.secret {
		return 0, nil, problem{403, "Forbidden."}
	}
	if r.Method != "POST" {
		return 0, nil, methodError
	}
	var data result
	if err := decode(r, &data); err != nil {
		return 0, nil, err
	}
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		return 0, nil, err
	}
	defer tx.Rollback()
	var owner, id int64
	var bot, provider, status, token string
	err = tx.QueryRow(`SELECT d.owner_id,d.id,d.bot,d.provider,g.status,coalesce(g.lease_token,'')
 FROM chat_generation g JOIN chat_dialog d ON d.id=g.dialog_id
 WHERE message_id=$1 AND attempt=$2 FOR UPDATE OF g`, data.MessageID, data.Attempt).Scan(&owner, &id, &bot, &provider, &status, &token)
	if errors.Is(err, sql.ErrNoRows) {
		return 204, nil, nil
	}
	if err != nil {
		return 0, nil, err
	}
	if status == "done" || status == "failed" {
		return 204, nil, nil
	}
	switch r.URL.Path {
	case "/internal/claim":
		token = randomKey()
		res, err := tx.Exec(`UPDATE chat_generation SET status='processing',lease_token=$2,lease_until=clock_timestamp()+interval '90 seconds'
 WHERE message_id=$1 AND (status='queued' OR lease_until<=clock_timestamp())`, data.MessageID, token)
		if err != nil {
			return 0, nil, err
		}
		if n, err := res.RowsAffected(); err != nil || n == 0 {
			return 409, nil, err
		}
		items, err := history(tx, id, 0, data.MessageID)
		if err != nil {
			return 0, nil, err
		}
		if err = notify(tx, data.MessageID, owner, 0); err != nil {
			return 0, nil, err
		}
		return 200, map[string]any{"bot": bot, "provider": provider, "token": token, "messages": items}, tx.Commit()
	case "/internal/finish":
		// A previous worker may still be running after another worker took the lease.
		if status != "processing" || token != data.Token {
			return 409, nil, nil
		}
		if (strings.TrimSpace(data.Text) == "") == (data.Error == "") {
			return 0, nil, problem{400, "Expected an answer or error."}
		}
		mid := data.MessageID
		status = "failed"
		if data.Error == "" {
			status = "done"
			err = tx.QueryRow(`INSERT INTO chat_message(recipient_id,dialog_id,text,created_at,reply_to)
 VALUES($1,$2,$3,now() AT TIME ZONE 'UTC',$4) RETURNING id`, owner, id, data.Text, data.MessageID).Scan(&mid)
			if err != nil {
				return 0, nil, err
			}
		}
		if _, err = tx.Exec("UPDATE chat_generation SET status=$2,error=nullif($3,''),lease_token=NULL,lease_until=NULL WHERE message_id=$1", data.MessageID, status, data.Error); err != nil {
			return 0, nil, err
		}
		if err = touch(tx, id, mid, owner); err != nil {
			return 0, nil, err
		}
		return 204, nil, tx.Commit()
	default:
		return 0, nil, missing
	}
}
