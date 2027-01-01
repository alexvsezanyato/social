package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"math"
	"os"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	_ "github.com/lib/pq"
)

var (
	scenario    = flag.String("scenario", "chat", "chat, history, direct or bot")
	rates       = flag.String("rates", "10,25,50,100,200,400,800,1600", "offered requests per second")
	duration    = flag.Duration("step", 15*time.Second, "time per rate")
	users       = flag.Int("users", 64, "test accounts")
	concurrency = flag.Int("concurrency", 256, "maximum simultaneous HTTP requests")
	timeout     = flag.Duration("timeout", 3*time.Second, "request deadline")
	limit       = flag.Duration("p95", time.Second, "p95 threshold")
	errors      = flag.Float64("errors", 1, "maximum HTTP failure percentage")
	pending     = flag.Int("pending", 30, "maximum unanswered bot requests")
	keepGoing   = flag.Bool("continue", false, "run all stages despite exceeded thresholds")
	sse         = flag.Int("sse", 0, "number of open SSE subscriptions")
	recovery    = flag.Duration("recovery", 20*time.Second, "maximum wait for bot replies after load")
	model       = flag.Bool("model", false, "serve the isolated Ollama stub")
	delay       = flag.Duration("delay", 150*time.Millisecond, "model response time")
)

type pipeline struct{ Outbox, Queued, Processing, Done, Failed, Replies int }

func snapshot(db *sql.DB) (pipeline, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var p pipeline
	err := db.QueryRowContext(ctx, `SELECT (SELECT count(*) FROM chat_outbox),
 count(*) FILTER(WHERE status='queued'),count(*) FILTER(WHERE status='processing'),
 count(*) FILTER(WHERE status='done'),count(*) FILTER(WHERE status='failed'),
 (SELECT count(*) FROM chat_message WHERE reply_to IS NOT NULL) FROM chat_generation`).
		Scan(&p.Outbox, &p.Queued, &p.Processing, &p.Done, &p.Failed, &p.Replies)
	return p, err
}

type stage struct {
	TargetRPS, Skipped         int
	SentRPS, GoodRPS, ErrorPct float64
	P50ms, P95ms, P99ms        float64
	Status                     map[string]int
	SSEEvents, SSEClosed       int64
	Pipeline                   *pipeline `json:",omitempty"`
	Reasons                    []string
}

func percentile(times []time.Duration, percent int) float64 {
	if len(times) == 0 {
		return 0
	}
	return float64(times[(len(times)*percent-1)/100].Microseconds()) / 1000
}

func measure(rate int, accounts []user, key *int, stream *streams) stage {
	count := rate * int(*duration/time.Second)
	result := stage{TargetRPS: rate, Status: map[string]int{}}
	times := make([]time.Duration, 0, count)
	slots := make(chan struct{}, *concurrency)
	var mu sync.Mutex
	var wg sync.WaitGroup
	events := stream.events.Load()
	closed := stream.closed.Load()
	start := time.Now()
	// Fixed arrival schedule. Waiting for a slow response must not reduce the offered load.
	for i := 0; i < count; i++ {
		due := start.Add(time.Duration(i) * time.Second / time.Duration(rate))
		if wait := time.Until(due); wait > 0 {
			time.Sleep(wait)
		} else if wait < -50*time.Millisecond {
			result.Skipped++
			continue
		}
		select {
		case slots <- struct{}{}:
		default:
			result.Skipped++
			continue
		}
		(*key)++
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			began := time.Now()
			code := send(accounts, *scenario, id)
			elapsed := time.Since(began)
			mu.Lock()
			times = append(times, elapsed)
			result.Status[code]++
			mu.Unlock()
			<-slots
		}(*key)
	}
	time.Sleep(time.Until(start.Add(*duration)))
	wg.Wait()
	elapsed := time.Since(start).Seconds()
	result.SSEEvents = stream.events.Load() - events
	result.SSEClosed = stream.closed.Load() - closed
	sort.Slice(times, func(i, j int) bool { return times[i] < times[j] })
	result.P50ms = percentile(times, 50)
	result.P95ms = percentile(times, 95)
	result.P99ms = percentile(times, 99)
	success := result.Status["201"]
	if *scenario == "history" {
		success = result.Status["200"]
	}
	result.SentRPS = float64(len(times)) / duration.Seconds()
	result.GoodRPS = float64(success) / elapsed
	if len(times) > 0 {
		result.ErrorPct = 100 * float64(len(times)-success) / float64(len(times))
	}
	return result
}
func (s stage) violations() []string {
	var why []string
	if s.Skipped > 0 {
		why = append(why, "generator capacity")
	}
	if s.ErrorPct > *errors {
		why = append(why, "HTTP errors")
	}
	if s.P95ms > float64(*limit)/float64(time.Millisecond) {
		why = append(why, "HTTP p95")
	}
	if s.SSEClosed > 0 {
		why = append(why, "SSE closed")
	}
	if p := s.Pipeline; p != nil {
		if p.Queued+p.Processing > *pending {
			why = append(why, "bot backlog")
		}
		if p.Failed > 0 || p.Replies != p.Done {
			why = append(why, "bot failure")
		}
	}
	return why
}
func plan() ([]int, error) {
	switch *scenario {
	case "chat", "direct", "history", "bot":
	default:
		return nil, fmt.Errorf("unknown scenario")
	}
	if *duration < time.Second || *duration%time.Second != 0 || *users < 2 || *sse < 0 || *sse > *users || *concurrency < 1 || *timeout <= 0 || *limit <= 0 || *errors < 0 || *errors > 100 || math.IsNaN(*errors) || *pending < 0 || *recovery < 0 {
		return nil, fmt.Errorf("invalid options, see -help")
	}
	var steps []int
	for _, str := range strings.Split(*rates, ",") {
		rate, err := strconv.Atoi(strings.TrimSpace(str))
		if err != nil || rate < 1 || rate > 5000000/int(duration.Seconds()) {
			return nil, fmt.Errorf("invalid rate or more than 5 million requests in a step")
		}
		steps = append(steps, rate)
	}
	return steps, nil
}

func run() error {
	steps, err := plan()
	if err != nil {
		return err
	}
	db, err := sql.Open("postgres", "postgres://loadtest:loadtest@postgres/loadtest?sslmode=disable")
	if err != nil {
		return err
	}
	defer db.Close()
	accounts, err := setup(db, *users, *timeout)
	if err != nil {
		return err
	}
	if *scenario == "history" {
		for i, u := range accounts {
			peer := accounts[(i+1)%len(accounts)]
			if _, err := db.Exec(`INSERT INTO chat_message (sender_id,recipient_id,text,created_at)
                SELECT $1,$2,'History '||n,now() AT TIME ZONE 'UTC' FROM generate_series(1,50) n`, u.id, peer.id); err != nil {
				return err
			}
		}
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	var stream streams
	for _, u := range accounts[:*sse] {
		if err := stream.listen(ctx, u); err != nil {
			return err
		}
	}
	out := json.NewEncoder(os.Stdout)
	out.Encode(map[string]any{
		"Workers": os.Getenv("WORKERS"), "ModelDelay": os.Getenv("MODEL_DELAY"), "Timeout": timeout.String(),
		"Scenario": *scenario, "Users": *users, "SSE": *sse, "Step": duration.String(), "Rates": steps, "Concurrency": *concurrency, "P95": limit.String(), "ErrorLimitPct": *errors, "MaxPending": *pending})
	key, first, last := 0, 0, 0
	for _, rate := range steps {
		s := measure(rate, accounts, &key, &stream)
		if *scenario == "bot" {
			p, err := snapshot(db)
			if err != nil {
				out.Encode(s)
				return err
			}
			s.Pipeline = &p
		}
		s.Reasons = s.violations()
		out.Encode(s)
		if len(s.Reasons) > 0 {
			if first == 0 {
				first = rate
			}
			if !*keepGoing {
				break
			}
		} else if first == 0 {
			last = rate
		}
	}
	summary := map[string]any{"LastPassingRPS": last, "FirstExceededRPS": first}
	if *scenario == "bot" {
		start := time.Now()
		for {
			p, err := snapshot(db)
			if err != nil {
				return err
			}
			empty := p.Queued+p.Processing+p.Outbox == 0
			if empty || time.Since(start) >= *recovery {
				summary["Drained"] = empty
				summary["DrainSeconds"] = time.Since(start).Seconds()
				summary["Final"] = p
				break
			}
			time.Sleep(250 * time.Millisecond)
		}
	}
	return out.Encode(summary)
}
func main() {
	flag.Parse()
	if *model {
		log.Fatal(mockModel(*delay))
	}
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
