<?php

it('restricts gateway identity to signed-in users', function () {
    foreach (['GET', 'POST', 'PATCH'] as $method) {
        expect($this->json($method, '/api/events/identity')->getStatusCode())->toBe(401);
    }
    $this->register('Alice');
    $this->login('Alice');
    foreach (['GET', 'POST', 'PATCH'] as $method) {
        expect($this->json($method, '/api/events/identity')->headers->get('X-User-Id'))->toBe('1');
    }
});
