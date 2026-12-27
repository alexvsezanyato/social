<?php

beforeEach(function () {
    $this->register('Alice');
    $this->register('Bob');
    $this->login('Bob');
});

it('explains why the name was rejected and saves a corrected name', function () {
    $response = $this->json('PATCH', '/api/users/2', ['public' => 'MYNAME?']);
    expect($response->getStatusCode())->toBe(400)
        ->and(json_decode($response->getContent(), true)['message'])->toContain('“?”', 'English letters')
        ->and(json_decode($this->json('GET', '/api/users/2')->getContent(), true)['public'])->toBe('');

    $response = $this->json('PATCH', '/api/users/2', ['public' => 'MYNAME']);
    expect($response->getStatusCode())->toBe(204)
        ->and(json_decode($this->json('GET', '/api/users/2')->getContent(), true)['public'])->toBe('MYNAME');
});

it('explains missing names and length limits', function (string $name, string $reason) {
    $response = $this->json('PATCH', '/api/users/2', ['public' => $name]);
    expect($response->getStatusCode())->toBe(400)
        ->and(json_decode($response->getContent(), true)['message'])->toContain($reason);
})->with([
    ['', 'Enter a public name'],
    ['AB', '3 to 20'],
    [str_repeat('A', 21), '3 to 20'],
]);

it('distinguishes editing another profile from an invalid name', function () {
    $response = $this->json('PATCH', '/api/users/1', ['public' => 'MYNAME']);
    expect($response->getStatusCode())->toBe(403)
        ->and(json_decode($response->getContent(), true)['message'])->toContain('your own profile');
});
