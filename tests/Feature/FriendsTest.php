<?php

use Symfony\Component\HttpFoundation\Request;

beforeEach(function () {
    $this->register('Alice');
    $this->register('Bob');
    $this->register('Carol');
    $this->login('Alice');
});

it('only lets the signed-in user modify their own friend list', function () {
    expect($this->json('PUT', '/api/users/2/friends/3')->getStatusCode())->toBe(403)
        ->and($this->json('PUT', '/api/users/1/friends/2')->getStatusCode())->toBe(201)
        ->and($this->json('PUT', '/api/users/1/friends/2')->getStatusCode())->toBe(204)
        ->and($this->json('DELETE', '/api/users/2/friends/3')->getStatusCode())->toBe(403);

    $friends = json_decode($this->json('GET', '/api/users/1/friends')->getContent(), true);
    $suggested = json_decode($this->json('GET', '/api/users/1/friends/suggestions')->getContent(), true);
    expect(array_column($friends, 'login'))->toBe(['Bob'])
        ->and(array_column($suggested, 'login'))->toBe(['Carol'])
        ->and($this->json('DELETE', '/api/users/1/friends/2')->getStatusCode())->toBe(204)
        ->and($this->json('GET', '/api/users/1/friends')->getContent())->toBe('[]');
});

it('uses the verified identity consistently when the session is stale', function () {
    $this->send(Request::create('/auth/logout'));
    $cookie = $this->login('Bob')->headers->getCookies()[0]->getValue();
    $this->session->set('id', 1);
    $this->session->set('hash', 'stale');

    $request = Request::create('/api/users/0', cookies: ['pid' => $cookie]);
    $response = $this->send($request);
    expect(json_decode($response->getContent(), true)['login'])->toBe('Bob');

    $request = Request::create('/api/users/0', cookies: ['pid' => 'invalid']);
    expect($this->send($request)->getStatusCode())->toBe(307);
});
