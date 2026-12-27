<?php

namespace App\Services;

use Doctrine\DBAL\Connection;

final class PostgresEventPublisher implements EventPublisherInterface
{
    public function __construct(private Connection $connection)
    {
    }

    public function publish(string $channel, array $payload): void
    {
        $this->connection->executeStatement('SELECT pg_notify(?, ?)', [
            $channel, json_encode($payload, JSON_THROW_ON_ERROR),
        ]);
    }
}
