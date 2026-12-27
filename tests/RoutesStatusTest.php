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

it('renders the page title on direct visits', function (string $path, string $title) {
    if (!str_starts_with($path, '/auth/')) {
        $this->register('Alice');
        $this->login('Alice');
    }

    $response = $this->send(Request::create($path));
    expect($response->getContent())->toContain("<title>$title</title>", '/css/theme.css?v=', 'class="theme-toggle"');
    if (!str_starts_with($path, '/auth/')) {
        expect($response->getContent())->toContain('/css/main.css?v=');
    }
})->with([
    ['/', 'News'],
    ['/messages', 'Messages'],
    ['/profile/index?id=1', 'Profile'],
    ['/friends', 'Friends'],
    ['/profile/settings', 'Profile settings'],
    ['/auth/login', 'Login'],
    ['/auth/register', 'Register'],
]);
