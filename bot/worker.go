package main

import (
	"bytes"
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	amqp "github.com/rabbitmq/amqp091-go"
	"log"
	"net/http"
	"os"
	"strings"
	"time"
)

type job struct {
	MessageID int64 `json:"messageId"`
	Attempt   int   `json:"attempt"`
}
type claim struct {
	Bot, Provider, Token string
	Messages             []Message
}
type result struct {
	job
	Token string `json:"token"`
	Text  string `json:"text,omitempty"`
	Error string `json:"error,omitempty"`
}

type worker struct {
	catalog     *Catalog
	url, secret string
	client      *http.Client
}

func (c *Catalog) work() {
	w := worker{c, cmp.Or(os.Getenv("MESSAGING_URL"), "http://messaging:8080/internal/"), os.Getenv("WORKER_TOKEN"), &http.Client{Timeout: 15 * time.Second}}
	if w.secret == "" {
		log.Fatal("WORKER_TOKEN required")
	}
	for {
		log.Printf("consumer reconnecting: %v", w.consume())
		time.Sleep(3 * time.Second)
	}
}
func (w *worker) consume() error {
	conn, err := amqp.Dial(os.Getenv("RABBITMQ_URL"))
	if err != nil {
		return err
	}
	defer conn.Close()
	ch, err := conn.Channel()
	if err != nil {
		return err
	}
	if err = ch.ExchangeDeclare("messaging.events", "topic", true, false, false, false, nil); err != nil {
		return err
	}
	q, err := ch.QueueDeclare("bots.replies", true, false, false, false, amqp.Table{"x-queue-type": "quorum", "x-delivery-limit": int32(-1)})
	if err != nil {
		return err
	}
	if err = ch.QueueBind(q.Name, "message.available.bot", "messaging.events", false, nil); err != nil {
		return err
	}
	if err = ch.Qos(1, 0, false); err != nil {
		return err
	}
	deliveries, err := ch.Consume(q.Name, "", false, false, false, false, nil)
	if err != nil {
		return err
	}
	for d := range deliveries {
		var j job
		if json.Unmarshal(d.Body, &j) != nil || j.MessageID <= 0 || j.Attempt <= 0 {
			if err = d.Reject(false); err != nil {
				return err
			}
			continue
		}
		if err = w.process(j); err != nil {
			return err
		} // closing the channel returns unacked deliveries
		if err = d.Ack(false); err != nil {
			return err
		}
	}
	return errors.New("delivery channel closed")
}
func (w *worker) post(path string, payload, out any) (int, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return 0, err
	}
	req, err := http.NewRequest("POST", w.url+path, bytes.NewReader(body))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", "Bearer "+w.secret)
	req.Header.Set("Content-Type", "application/json")
	res, err := w.client.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	switch res.StatusCode {
	case 200:
		if out == nil {
			return 0, errors.New("unexpected response")
		}
		err = json.NewDecoder(res.Body).Decode(out)
	case 204, 409:
	default:
		return 0, fmt.Errorf("%s returned %d", path, res.StatusCode)
	}
	return res.StatusCode, err
}

func (w *worker) process(j job) error {
	var c claim
	for {
		code, err := w.post("claim", j, &c)
		if err != nil || code == 204 {
			return err
		}
		if code == 200 {
			break
		}
		// A redelivery can precede expiration of a crashed worker's lease.
		time.Sleep(2 * time.Second)
	}
	reply := w.catalog.generate(j, c)
	// Reuse the same result if the commit succeeded but the HTTP response was lost.
	for i := 0; i < 4; i++ {
		code, err := w.post("finish", reply, nil)
		if err == nil && code == 204 {
			return nil
		}
		if code == 409 {
			return errors.New("lease replaced")
		}
		if i == 3 {
			return err
		}
		time.Sleep(time.Second << i)
	}
	return nil
}
func (c *Catalog) generate(j job, task claim) result {
	r := result{job: j, Token: task.Token}
	b := c.bots[task.Bot]
	if b == nil || b.Kind != task.Provider || b.provider == nil {
		r.Error = "Bot configuration changed. Reload this chat."
		return r
	}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	text, err := b.provider.Reply(ctx, task.Messages)
	switch {
	case errors.Is(err, errModelMissing):
		r.Error = "Ollama model not installed."
	case errors.Is(err, errLimited):
		r.Error = "Too many requests. Try again later."
	case ctx.Err() != nil:
		r.Error = "The bot took too long to respond."
	case err != nil || strings.TrimSpace(text) == "" || strings.ContainsRune(text, 0):
		r.Error = "Could not get a reply. Please try again."
	default:
		r.Text = text
	}
	return r
}
