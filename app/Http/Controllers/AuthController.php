<?php

namespace App\Http\Controllers;

use App\Helpers\ViewInterface;
use App\Services\UserService;
use Symfony\Component\HttpFoundation\Response;

class AuthController
{
    public function __construct(
        private ViewInterface $view,
        private UserService $userService,
    ) {
    }

    public function login()
    {
        return new Response($this->view->render('auth/login'));
    }

    public function register()
    {
        return new Response($this->view->render('auth/register'));
    }

    public function logout()
    {
        $this->userService->signOut();

        $response = new Response(status: Response::HTTP_TEMPORARY_REDIRECT, headers: [
            'location' => '/auth/login',
        ]);

        $response->headers->clearCookie('pid');

        return $response;
    }
}
