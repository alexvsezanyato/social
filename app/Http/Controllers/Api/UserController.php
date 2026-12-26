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

    public function patch(Request $request, int $id = 0)
    {
        $data = $request->toArray();

        if ($id === 0) {
            $id = $this->userService->getId();
        }

        if ($id !== $this->userService->getId()) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        $public = $data['public'];

        if (!preg_match('/^[0-9a-zA-Z\ ]{3,20}$/', $public)) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        $user = $this->userService->getCurrentUser();
        $user->public = $public;
        $this->entityManager->flush();

        return new Response(status: Response::HTTP_NO_CONTENT);
    }
}
