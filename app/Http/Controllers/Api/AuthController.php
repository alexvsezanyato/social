<?php

namespace App\Http\Controllers\Api;

use App\Entities\User;
use App\Repositories\UserRepository;
use App\Services\UserService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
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

        $login = is_string($data['login'] ?? null) ? trim($data['login']) : '';
        $password = $data['password'] ?? null;
        if ($login === '' || !is_string($password) || $password === '') {
            return new JsonResponse(['message' => 'Enter your login and password.'], 400);
        }

        $user = $this->userRepository->findOneBy([
            'login' => $login,
        ]);

        if (!$user) {
            return new JsonResponse(['message' => 'Incorrect login or password.'], 400);
        }

        $salt = $user->salt;
        $hash = hash('sha512', $password . $salt);

        if ($hash !== $user->hash) {
            return new JsonResponse(['message' => 'Incorrect login or password.'], 400);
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

        $login = is_string($data['login'] ?? null) ? trim($data['login']) : '';
        $password = $data['password'] ?? null;
        $prepeat = $data['prepeat'] ?? null;
        $age = $data['age'] ?? null;

        if (strlen($login) === 0) {
            return new JsonResponse(['message' => 'Enter a login.'], 400);
        }

        if ($password !== $prepeat) {
            return new JsonResponse(['message' => 'Passwords do not match.'], 400);
        }

        if (!is_string($password) || $password === '') {
            return new JsonResponse(['message' => 'Enter a password.'], 400);
        }

        if (filter_var($age, FILTER_VALIDATE_INT, ['options' => ['min_range' => 14, 'max_range' => 2147483647]]) === false) {
            return new JsonResponse(['message' => 'Enter your age in whole years. You must be at least 14.'], 400);
        }

        $salt = base64_encode(random_bytes((int)floor(32 * 0.66)));
        $hash = hash('sha512', $password . $salt);

        $count = $this->userRepository->count([
            'login' => $login,
        ]);

        if ($count) {
            return new JsonResponse(['message' => 'This login is already taken.'], 400);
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
