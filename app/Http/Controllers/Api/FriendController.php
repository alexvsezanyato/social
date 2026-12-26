<?php

namespace App\Http\Controllers\Api;

use App\Entities\User;
use App\Http\Serializers\UserSerializer;
use App\Repositories\UserRepository;
use App\Services\UserService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

class FriendController
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private UserRepository $userRepository,
        private UserService $userService,
    ) {
    }

    public function index(int $userId): Response
    {
        $user = $this->userRepository->find($userId);
        if (!$user) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        return new JsonResponse(UserSerializer::collection($user->friends));
    }

    public function create(int $userId, int $friendId): Response
    {
        $user = $this->owner($userId);
        if (!$user) {
            return new Response(status: Response::HTTP_FORBIDDEN);
        }

        if ($friendId === $user->id) {
            return new Response(status: Response::HTTP_BAD_REQUEST);
        }

        $friend = $this->userRepository->find($friendId);
        if (!$friend) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        if ($user->friends->contains($friend)) {
            return new Response(status: Response::HTTP_NO_CONTENT);
        }

        $user->friends->add($friend);
        $this->entityManager->flush();

        return new Response(status: Response::HTTP_CREATED);
    }

    public function delete(int $userId, int $friendId): Response
    {
        $user = $this->owner($userId);
        if (!$user) {
            return new Response(status: Response::HTTP_FORBIDDEN);
        }

        $friend = $this->userRepository->find($friendId);
        if (!$friend) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        $user->friends->removeElement($friend);
        $this->entityManager->flush();

        return new Response(status: Response::HTTP_NO_CONTENT);
    }

    private function owner(int $userId): ?User
    {
        $user = $this->userService->getCurrentUser();
        return ($userId === 0 || $userId === $user?->id) ? $user : null;
    }

    public function suggestions(int $userId): Response
    {
        $users = $this->userRepository->findSuggestedFriends($userId);
        return new JsonResponse(UserSerializer::collection($users));
    }
}
