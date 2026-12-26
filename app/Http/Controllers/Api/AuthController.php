<?php

namespace App\Http\Controllers\Api;

use App\Entities\User;
use App\Repositories\UserRepository;
use App\Services\UserService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthController
{
    public function __construct(
        private UserRepository $userRepository,
        private UserService $userService,
        private EntityManagerInterface $entityManager,
    ) {
    }

    public function login(Request $request)
    {
        $data = $request->toArray();

        $login = $data['login'];
        $password = $data['password'];

        $user = $this->userRepository->findOneBy([
            'login' => $login,
        ]);

        if (!$user) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        $salt = $user->salt;
        $hash = hash('sha512', $password . $salt);

        if ($hash !== $user->hash) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        if ($user->random === null || $user->random === '') {
            $user->random = bin2hex(random_bytes(32));
            $this->entityManager->flush();
        }

        $response = new Response(status: Response::HTTP_NO_CONTENT);
        $response->headers->setCookie($this->userService->signIn($user));

        return $response;
    }

    public function register(Request $request)
    {
        $data = $request->toArray();

        $login = trim($data['login']);
        $password = $data['password'];
        $prepeat = $data['prepeat'];
        $age = trim($data['age']);

        if (strlen($login) === 0) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        if ($password != $prepeat) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        if (strlen($password) === 0) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        if (!is_numeric($age) || (int)$age < 14) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        $salt = base64_encode(random_bytes((int)floor(32 * 0.66)));
        $hash = hash('sha512', $password . $salt);

        $count = $this->userRepository->count([
            'login' => $login,
        ]);

        if ($count) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        $user = new User();
        $user->login = $login;
        $user->age = (int)$age;
        $user->hash = $hash;
        $user->salt = $salt;
        $user->random = bin2hex(random_bytes(32));

        $this->entityManager->persist($user);
        $this->entityManager->flush();

        return new Response(status: Response::HTTP_NO_CONTENT);
    }
}
