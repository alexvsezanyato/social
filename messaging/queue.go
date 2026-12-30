package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	amqp "github.com/rabbitmq/amqp091-go"
	"log"
	"os"
	"time"
)

func (s *service) publishLoop() {
	for {
		log.Printf("publisher reconnecting: %v", s.relay(context.Background()))
		time.Sleep(3 * time.Second)
	}
}
func (s *service) relay(ctx context.Context) error {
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
	if err = ch.Confirm(false); err != nil {
		return err
	}
	returns := ch.NotifyReturn(make(chan amqp.Return, 1))
	confirms := ch.NotifyPublish(make(chan amqp.Confirmation, 1))
	for {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		// One in-flight publish per channel. A crash before DELETE causes safe redelivery.
		var j job
		err = s.db.QueryRow("SELECT message_id,attempt FROM chat_outbox ORDER BY message_id,attempt LIMIT 1").Scan(&j.MessageID, &j.Attempt)
		if errors.Is(err, sql.ErrNoRows) {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(300 * time.Millisecond):
			}
			continue
		}
		if err != nil {
			return err
		}
		body, _ := json.Marshal(j)
		err = ch.Publish("messaging.events", "message.available.bot", true, false, amqp.Publishing{
			ContentType: "application/json", DeliveryMode: amqp.Persistent, MessageId: fmt.Sprintf("%d:%d", j.MessageID, j.Attempt), Body: body})
		if err != nil {
			return err
		}
		select {
		case confirm := <-confirms:
			if !confirm.Ack {
				return errors.New("publication not confirmed")
			}
		case <-time.After(10 * time.Second):
			return errors.New("confirmation timeout")
		}
		// RabbitMQ returns mandatory unroutable messages before the publisher ack.
		select {
		case <-returns:
			return errors.New("no route to worker")
		default:
		}
		if _, err = s.db.Exec("DELETE FROM chat_outbox WHERE message_id=$1 AND attempt=$2", j.MessageID, j.Attempt); err != nil {
			return err
		}
	}
}
