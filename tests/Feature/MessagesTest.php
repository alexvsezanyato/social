<?php

use Symfony\Component\HttpFoundation\Request;

it('restricts messages and event identity to signed-in users', function () {
    expect($this->json('GET', '/api/messages')->getStatusCode())->toBe(401)
        ->and($this->json('GET', '/api/events/identity')->getStatusCode())->toBe(401)
        ->and($this->json('POST', '/api/events/identity')->getStatusCode())->toBe(401);
});

it('keeps both sides of a conversation private and validates recipients', function () {
    foreach (['Alice', 'Bob', 'Carol'] as $login) {
        $this->register($login);
    }
    $this->login('Alice');
    expect($this->json('GET', '/api/events/identity')->headers->get('X-User-Id'))->toBe('1');
    expect($this->json('POST', '/api/events/identity')->headers->get('X-User-Id'))->toBe('1');
    foreach ([[1, 'Hi', 400], [2, ' ', 400], [3, str_repeat('x', 2001), 400], [99, 'Hi', 404]] as [$id, $text, $code]) {
        expect($this->json('POST', '/api/messages', ['recipientId' => $id, 'text' => $text])->getStatusCode())->toBe($code);
    }
    $created = $this->json('POST', '/api/messages', ['recipientId' => 2, 'senderId' => 3, 'text' => 'Привет']);
    expect($created->getStatusCode())->toBe(201)
        ->and(json_decode($created->getContent(), true)['senderId'])->toBe(1);
    $this->send(Request::create('/auth/logout'));
    $this->login('Bob');
    $this->json('POST', '/api/messages', ['recipientId' => 1, 'text' => 'Hello']);
    $get = fn ($query) => array_column(json_decode($this->json('GET', '/api/messages'.$query)->getContent(), true), 'text');
    expect($get('?peerId=1'))->toBe(['Привет', 'Hello'])
        ->and($get('?peerId=1&before=2'))->toBe(['Привет'])
        ->and($get(''))->toBe(['Hello']);
    $this->send(Request::create('/auth/logout'));
    $this->login('Carol');
    expect($get(''))->toBe([])->and($get('?peerId=1'))->toBe([])->and($get('?peerId=2'))->toBe([]);
});
