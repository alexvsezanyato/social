<?php

namespace App\Services;

interface EventPublisherInterface
{
    public function publish(string $channel, array $payload): void;
}
