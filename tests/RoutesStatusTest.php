<?php

use Symfony\Component\HttpFoundation\Request;

uses(Tests\TestCase::class);

it('renders guest pages without a current user', function (string $path) {
    $response = $this->send(Request::create($path));
    expect($response->getStatusCode())->toBe(200)
        ->and($response->getContent())->not->toContain('data-current-user');
})->with(['/auth/login', '/auth/register']);

it('returns the signed-in user in the page without private fields', function () {
    $this->register('Alice "&<');
    $this->login('Alice "&<');

    $response = $this->send(Request::create('/profile/index'));
    expect($response->getStatusCode())->toBe(200);
    preg_match('/data-current-user="([^"]+)"/', $response->getContent(), $matches);
    $user = json_decode(html_entity_decode($matches[1]), true, flags: JSON_THROW_ON_ERROR);

    expect($user)->toBe(['id' => 1, 'login' => 'Alice "&<', 'age' => 20, 'public' => '']);
});
