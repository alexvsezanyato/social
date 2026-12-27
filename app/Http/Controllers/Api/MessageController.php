<?php

namespace App\Http\Controllers\Api;

use App\Entities\Message;
use App\Repositories\UserRepository;
use App\Services\MessageService;
use App\Services\UserService;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

final class MessageController
{
    public function __construct(
        private UserService $users,
        private UserRepository $repository,
        private MessageService $messages,
    ) {
    }

    public function identity(): Response
    {
        return new Response(status: 204, headers: ['X-User-Id' => (string) $this->users->getId()]);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $this->users->getCurrentUser();
        if (!$request->query->has('peerId')) {
            $messages = $this->messages->latest($user);
        } else {
            $peer = $this->repository->find($request->query->getInt('peerId'));
            if (!$peer || $peer === $user) {
                return new JsonResponse(['message' => 'Conversation not found.'], 404);
            }
            $before = $request->query->getInt('before') ?: null;
            $messages = $this->messages->history($user, $peer, $before);
        }

        return new JsonResponse(array_map(self::serialize(...), $messages), headers: ['Cache-Control' => 'private, no-store']);
    }

    public function create(Request $request): JsonResponse
    {
        $data = $request->toArray();
        $text = $data['text'] ?? null;
        $id = $data['recipientId'] ?? null;
        if (!is_int($id) || $id <= 0 || $id === $this->users->getId()) {
            return new JsonResponse(['message' => 'Choose another user.'], 400);
        }
        if (!is_string($text) || trim($text) === '' || mb_strlen($text) > 2000) {
            return new JsonResponse(['message' => 'Enter a message of up to 2000 characters.'], 400);
        }
        $peer = $this->repository->find($id);
        if (!$peer) {
            return new JsonResponse(['message' => 'Recipient not found.'], 404);
        }

        $message = $this->messages->send($this->users->getCurrentUser(), $peer, trim($text));
        return new JsonResponse(self::serialize($message), 201);
    }

    private static function serialize(Message $message): array
    {
        return [
            'id' => $message->id,
            'senderId' => $message->sender->id,
            'recipientId' => $message->recipient->id,
            'text' => $message->text,
            'createdAt' => $message->createdAt->format('Y-m-d\TH:i:s\Z'),
        ];
    }
}
