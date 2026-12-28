<?php

namespace App\Http\Controllers\Api;

use App\Http\Serializers\PostSerializer;
use App\Repositories\PostRepository;
use App\Services\PostService;
use App\Services\UserService;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

class PostController
{
    public function __construct(
        private UserService $userService,
        private PostService $postService,
        private PostRepository $postRepository,
    ) {
    }

    public function create(Request $request): Response
    {
        $text = $request->request->get('text', '');
        $documents = $request->files->all('documents');
        $pictures = $request->files->all('pictures');

        if ($text === '' || mb_strlen($text) > 2000) {
            return new JsonResponse(['message' => 'Enter a post of up to 2000 characters.'], 400);
        }

        if (count($pictures) > 9 || count($documents) > 9) {
            return new JsonResponse(['message' => 'Attach up to 9 pictures and 9 documents.'], 400);
        }

        foreach ([$documents, $pictures] as $files) {
            foreach ($files as $file) {
                if (!$file instanceof UploadedFile || !$file->isValid()) {
                    return new JsonResponse(['message' => 'A file could not be uploaded. Check its size and try again.'], 400);
                }
            }
        }

        $post = $this->postService->create($this->userService->getCurrentUser(), $text, $documents, $pictures);
        return new JsonResponse(PostSerializer::serialize($post), Response::HTTP_CREATED);
    }

    public function delete(int $id): Response
    {
        $post = $this->postRepository->find($id);
        if (!$post) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        if ($post->author->id !== $this->userService->getId()) {
            return new Response(status: Response::HTTP_FORBIDDEN);
        }

        $this->postService->delete($post);
        return new Response(status: Response::HTTP_NO_CONTENT);
    }

    public function index(Request $request): JsonResponse
    {
        $before = $request->query->getInt('before', -1);
        $posts = $this->postRepository->findWithPagination(
            before: $before === -1 ? null : $before,
            limit: $request->query->getInt('limit', 1),
            authorId: $request->query->getInt('authorId') ?: $this->userService->getId(),
        );

        return new JsonResponse(array_map(PostSerializer::serialize(...), $posts));
    }

    public function show(int $id): Response
    {
        $post = $this->postRepository->find($id);
        if (!$post) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        return new JsonResponse(PostSerializer::serialize($post));
    }
}
