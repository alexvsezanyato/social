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

        return new JsonResponse(UserSerializer::profile($user));
    }

    public function patch(Request $request, int $id = 0): Response
    {
        $user = $this->userService->getCurrentUser();
        if (!$user || ($id !== 0 && $id !== $user->id)) {
            return new JsonResponse([
                'message' => 'You can only edit your own profile.',
            ], Response::HTTP_FORBIDDEN);
        }

        $data = $request->toArray();
        $limits = ['public' => 20, 'city' => 80, 'occupation' => 100, 'interests' => 200, 'bio' => 300];
        $changes = array_intersect_key($data, $limits);
        if (!$changes) {
            return new JsonResponse(['message' => 'No profile fields supplied.'], Response::HTTP_BAD_REQUEST);
        }

        foreach ($changes as $field => $value) {
            if (!is_string($value) || str_contains($value, "\0")) {
                return new JsonResponse(['message' => 'Invalid profile text.'], Response::HTTP_BAD_REQUEST);
            }
            $value = trim($value);
            $length = mb_strlen($value);
            if ($field === 'public') {
                if ($length < 3 || $length > $limits[$field]) {
                    return new JsonResponse([
                        'message' => 'Public name must be 3 to 20 characters long.',
                    ], Response::HTTP_BAD_REQUEST);
                }
                if (preg_match('/[^a-zA-Zа-яА-ЯёЁ0-9 ]/u', $value, $invalid)) {
                    return new JsonResponse([
                        'message' => "“{$invalid[0]}” is not allowed. Use only Russian or English letters, digits and spaces.",
                    ], Response::HTTP_BAD_REQUEST);
                }
            } elseif ($length > $limits[$field]) {
                return new JsonResponse([
                    'message' => ucfirst($field)." must be at most {$limits[$field]} characters long.",
                ], Response::HTTP_BAD_REQUEST);
            }
            $changes[$field] = $value;
        }

        foreach ($changes as $field => $value) {
            $user->$field = $value;
        }
        $this->entityManager->flush();

        return new Response(status: Response::HTTP_NO_CONTENT);
    }
}
