<?php

namespace App\Http\Controllers\Api;

use App\Services\UserService;
use Symfony\Component\HttpFoundation\Response;

final class MessageController
{
    public function __construct(
        private UserService $users,
    ) {
    }

    public function identity(): Response
    {
        return new Response(status: 204, headers: ['X-User-Id' => (string) $this->users->getId()]);
    }
}
