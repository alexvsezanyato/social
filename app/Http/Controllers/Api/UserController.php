<?php

namespace App\Http\Controllers\Api;

use App\Http\Serializers\UserSerializer;
use App\Repositories\UserRepository;
use Symfony\Component\HttpFoundation\JsonResponse;
use Doctrine\ORM\EntityManagerInterface;
use App\Services\UserService;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

class UserController
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private UserService $userService,
        private UserRepository $userRepository,
    ) {
    }

    public function index(): JsonResponse
    {
        return new JsonResponse(UserSerializer::collection($this->userRepository->findAll()));
    }

    public function show(int $id = 0): Response
    {
        $user = $id === 0 ? $this->userService->getCurrentUser() : $this->userRepository->find($id);
        if (!$user) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        return new JsonResponse(UserSerializer::serialize($user));
    }

    public function patch(Request $request, int $id = 0): Response
    {
        $user = $this->userService->getCurrentUser();
        if (!$user || ($id !== 0 && $id !== $user->id)) {
            return new JsonResponse([
                'message' => 'You can only edit your own profile.',
            ], Response::HTTP_FORBIDDEN);
        }

        $public = $request->toArray()['public'] ?? null;
        if (!is_string($public) || $public === '') {
            return new JsonResponse(['message' => 'Enter a public name.'], Response::HTTP_BAD_REQUEST);
        }

        $length = mb_strlen($public);
        if ($length < 3 || $length > 20) {
            return new JsonResponse([
                'message' => 'Public name must be 3 to 20 characters long.',
            ], Response::HTTP_BAD_REQUEST);
        }

        if (preg_match('/[^a-zA-Z0-9 ]/u', $public, $invalid)) {
            return new JsonResponse([
                'message' => "“{$invalid[0]}” is not allowed. Use only English letters, digits and spaces.",
            ], Response::HTTP_BAD_REQUEST);
        }

        $user->public = $public;
        $this->entityManager->flush();

        return new Response(status: Response::HTTP_NO_CONTENT);
    }
}
