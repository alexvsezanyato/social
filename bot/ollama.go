package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
)

var errModelMissing = errors.New("model missing in Ollama")

type Ollama struct {
	client                  *http.Client
	endpoint, model, system string
}

func newOllama(client *http.Client, base, model string) Ollama {
	if socket, ok := strings.CutPrefix(base, "unix://"); ok {
		client.Transport = &http.Transport{DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			return (&net.Dialer{}).DialContext(ctx, "unix", socket)
		}}
		base = "http://localhost:11434"
	}
	return Ollama{client: client, endpoint: strings.TrimRight(base, "/") + "/api/chat", model: model}
}

func (o Ollama) Reply(ctx context.Context, history []Message) (string, error) {
	messages := turns(history)
	if o.system != "" {
		messages = append([]turn{{Role: "system", Content: o.system}}, messages...)
	}
	body, err := json.Marshal(map[string]any{
		"model": o.model, "messages": messages, "stream": false,
		"options": map[string]int{"num_ctx": 4096, "num_predict": 512},
	})
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, o.endpoint, bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := o.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case 404:
		return "", errModelMissing
	case 429:
		return "", errLimited
	case 200:
	default:
		return "", fmt.Errorf("Ollama returned HTTP %d", resp.StatusCode)
	}
	var result struct {
		Message    turn
		Done       bool
		DoneReason string `json:"done_reason"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&result); err != nil {
		return "", err
	}
	reply := strings.TrimSpace(result.Message.Content)
	if !result.Done || result.Message.Role != "assistant" || reply == "" {
		return "", errors.New("invalid Ollama response")
	}
	if result.DoneReason == "length" {
		reply += "\n\n[Response length limit reached.]"
	}
	return reply, nil
}
