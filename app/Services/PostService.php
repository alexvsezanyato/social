<?php

namespace App\Services;

use App\Entities\Document;
use App\Entities\Picture;
use App\Entities\Post;
use App\Entities\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\File\UploadedFile;

class PostService
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private AttachmentStorage $storage,
    ) {
    }

    /**
     * @param UploadedFile[] $documents
     * @param UploadedFile[] $pictures
     */
    public function create(User $author, string $text, array $documents, array $pictures): Post
    {
        $post = new Post();
        $post->author = $author;
        $post->text = $text;
        $this->entityManager->persist($post);

        $uploads = [];
        foreach ($documents as $file) {
            $document = new Document();
            $post->documents->add($document);
            $uploads[] = [$document, $file];
        }
        foreach ($pictures as $file) {
            $picture = new Picture();
            $post->pictures->add($picture);
            $uploads[] = [$picture, $file];
        }

        foreach ($uploads as [$attachment, $file]) {
            $attachment->post = $post;
            $attachment->source = '';
            $attachment->mime = $file->getMimeType();
            $attachment->name = $file->getClientOriginalName();
            $this->entityManager->persist($attachment);
        }

        $stored = [];
        try {
            $this->entityManager->getConnection()->transactional(function () use ($uploads, &$stored) {
                // The generated IDs are the filenames. Keep the transaction open during the moves.
                $this->entityManager->flush();
                foreach ($uploads as [$attachment, $file]) {
                    $stored[] = $this->storage->store($attachment, $file);
                }
            });
        } catch (\Throwable $error) {
            $this->entityManager->close();
            $this->storage->remove($stored);
            throw $error;
        }

        return $post;
    }

    public function delete(Post $post): void
    {
        $paths = [];
        foreach ([$post->documents, $post->pictures] as $attachments) {
            foreach ($attachments as $attachment) {
                $paths[] = $this->storage->path($attachment);
            }
        }

        $this->entityManager->remove($post);
        $this->entityManager->flush();
        $this->storage->remove($paths);
    }
}
