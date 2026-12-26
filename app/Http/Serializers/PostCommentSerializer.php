<?php

namespace App\Http\Serializers;

use App\Entities\PostComment;

final class PostCommentSerializer
{
    public static function serialize(PostComment $comment): array
    {
        return [
            'id' => $comment->id,
            'author' => UserSerializer::serialize($comment->author),
            'postId' => $comment->post->id,
            'text' => $comment->text,
        ];
    }
}
