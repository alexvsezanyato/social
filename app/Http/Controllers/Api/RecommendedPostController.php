<?php

namespace App\Http\Controllers\Api;

use App\Http\Serializers\PostSerializer;
use App\Repositories\PostRepository;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;

class RecommendedPostController
{
    public function __construct(private PostRepository $postRepository)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $posts = $this->postRepository->findRecommended(
            limit: $request->query->getInt('limit', 1),
            from: $request->query->getInt('from'),
        );

        return new JsonResponse(array_map(PostSerializer::serialize(...), $posts));
    }
}
