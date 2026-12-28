<?php

namespace App\Http\Controllers\Api;

use App\Entities\PostComment;
use App\Http\Serializers\PostCommentSerializer;
use App\Repositories\PostCommentRepository;
use App\Repositories\PostRepository;
use App\Services\UserService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

class PostCommentController
{
    public function __construct(
        private UserService $userService,
        private EntityManagerInterface $entityManager,
        private PostCommentRepository $postCommentRepository,
        private PostRepository $postRepository,
    ) {
    }

    public function create(Request $request): Response
    {
        $data = $request->toArray();
        $text = $data['text'] ?? null;
        if (!is_string($text) || $text === '' || mb_strlen($text) > 2000) {
            return new JsonResponse(['message' => 'Enter a comment of up to 2000 characters.'], 400);
        }

        $post = $this->postRepository->find((int) ($data['postId'] ?? 0));
        if (!$post) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        $comment = new PostComment();
        $comment->author = $this->userService->getCurrentUser();
        $comment->post = $post;
        $comment->text = $text;
        $this->entityManager->persist($comment);
        $this->entityManager->flush();

        return new JsonResponse(PostCommentSerializer::serialize($comment), Response::HTTP_CREATED);
    }

    public function delete(int $id): Response
    {
        $comment = $this->postCommentRepository->find($id);

        if (!$comment) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        if ($comment->author->id !== $this->userService->getId()) {
            return new Response(status: Response::HTTP_FORBIDDEN);
        }

        $this->entityManager->remove($comment);
        $this->entityManager->flush();
        return new Response(status: Response::HTTP_NO_CONTENT);
    }

    public function show(int $id): Response
    {
        $comment = $this->postCommentRepository->find($id);
        if (!$comment) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        return new JsonResponse(PostCommentSerializer::serialize($comment));
    }
}
