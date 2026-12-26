<?php

namespace App\Http\Serializers;

use App\Entities\Document;
use App\Entities\Picture;
use App\Entities\Post;

final class PostSerializer
{
    public static function serialize(Post $post): array
    {
        $comments = [];
        foreach ($post->comments as $comment) {
            $comments[] = PostCommentSerializer::serialize($comment);
        }

        return [
            'id' => $post->id,
            'text' => $post->text,
            'author' => UserSerializer::serialize($post->author),
            'createdAt' => [
                'date' => $post->createdAt->format('Y-m-d'),
                'time' => $post->createdAt->format('H:i:s'),
            ],
            'pictures' => self::attachments($post->pictures),
            'documents' => self::attachments($post->documents),
            'comments' => $comments,
        ];
    }

    /** @param iterable<Document|Picture> $attachments */
    private static function attachments(iterable $attachments): array
    {
        $result = [];
        foreach ($attachments as $attachment) {
            $result[] = [
                'id' => $attachment->id,
                'pid' => $attachment->post->id,
                'name' => $attachment->name,
                'mime' => $attachment->mime,
                'source' => $attachment->source,
            ];
        }

        return $result;
    }
}
