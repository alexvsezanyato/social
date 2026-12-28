package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
)

// Providers receive only the authenticated user's recent conversation.
type Provider interface {
	Reply(context.Context, []Message) (string, error)
}

var errLimited = errors.New("provider rate limit")

type Claude struct {
	client                       *http.Client
	endpoint, key, model, system string
}

type turn struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

func turns(history []Message) []turn {
	result := make([]turn, len(history))
	for i, m := range history {
		result[i] = turn{m.Role, m.Text}
	}
	return result
}

func (c Claude) Reply(ctx context.Context, history []Message) (string, error) {
	payload := map[string]any{"model": c.model, "max_tokens": 1024, "messages": turns(history)}
	if c.system != "" {
		payload["system"] = c.system
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-api-key", c.key)
	req.Header.Set("anthropic-version", "2023-06-01")
	resp, err := c.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode == 429 {
		return "", errLimited
	}
	if resp.StatusCode != 200 {
		return "", fmt.Errorf("Claude returned HTTP %d", resp.StatusCode)
	}
	var result struct {
		Content    []struct{ Type, Text string }
		StopReason string `json:"stop_reason"`
	}
	if err = json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&result); err != nil {
		return "", err
	}
	var parts []string
	for _, block := range result.Content {
		if block.Type == "text" {
			parts = append(parts, block.Text)
		}
	}
	reply := strings.TrimSpace(strings.Join(parts, "\n"))
	if reply == "" {
		return "", errors.New("missing text in Claude response")
	}
	if result.StopReason == "max_tokens" {
		reply += "\n\n[Response length limit reached.]"
	}
	return reply, nil
}
