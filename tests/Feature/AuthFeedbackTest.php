<?php

use Symfony\Component\HttpFoundation\Request;

it('explains rejected registrations', function (array $fields, string $message) {
    $this->register('Alice');
    $response = $this->json('POST', '/api/auth/register', $fields + [
        'login' => 'Bob',
        'password' => 'abc',
        'prepeat' => 'abc',
        'age' => '20',
    ]);

    expect($response->getStatusCode())->toBe(400)
        ->and(json_decode($response->getContent(), true))->toBe(['message' => $message]);
})->with([
    [['login' => '   '], 'Enter a login.'],
    [['login' => ' Alice '], 'This login is already taken.'],
    [['password' => '', 'prepeat' => ''], 'Enter a password.'],
    [['password' => '01', 'prepeat' => '1'], 'Passwords do not match.'],
    [['age' => '13'], 'Enter your age in whole years. You must be at least 14.'],
    [['age' => '14.5'], 'Enter your age in whole years. You must be at least 14.'],
]);

it('returns the same login error for an unknown user and a wrong password', function () {
    $this->register('Alice');
    foreach (['Alice', 'Bob'] as $login) {
        $response = $this->json('POST', '/api/auth/login', ['login' => $login, 'password' => 'wrong']);
        expect($response->getStatusCode())->toBe(400)
            ->and(json_decode($response->getContent(), true))->toBe(['message' => 'Incorrect login or password.']);
    }
});

it('only redirects page requests when authentication is required', function () {
    expect($this->json('GET', '/api/posts')->getStatusCode())->toBe(401)
        ->and($this->send(Request::create('/profile/settings'))->getStatusCode())->toBe(307);
    $this->register('Alice', 14);
    $this->login('Alice');
    expect($this->json('POST', '/api/auth/login')->getStatusCode())->toBe(409);
});
